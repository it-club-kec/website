import { z } from 'zod'
import { adminDb } from '@/lib/db/admin'
import { leaveContacts } from '@/lib/db/contacts'
import { env } from '@/lib/env'
import { logProblem } from '@/lib/log'
import { signedBody } from '../signed-body'

const at = z.iso.datetime({ offset: true })
const input = z.strictObject({
  type: z.string(),
  at,
  email: z.string().min(1).max(100),
  broadcast: z.string().max(100).nullish(),
  to: z.string().max(320).nullish(),
  bounce: z.string().nullish(),
  detail: z.string().nullish(),
  why: z.string().nullish(),
})
type Event = z.output<typeof input>

/** Somebody pressed "Stop these emails" at Resend. */
const stopped = z.strictObject({
  type: z.literal('contact.updated'),
  at,
  address: z.email(),
  unsubscribed: z.literal(true),
})

type Sent = {
  type?: unknown
  created_at?: unknown
  data?: {
    email_id?: unknown
    broadcast_id?: unknown
    to?: unknown[]
    bounce?: { type?: unknown; subType?: unknown }
    failed?: { reason?: unknown }
    email?: unknown
    unsubscribed?: unknown
  }
} | null

/** Resend sends many fields. We take these and drop the rest. */
function read(body: string) {
  const { type, created_at: at, data } = (JSON.parse(body) as Sent) ?? {}
  const { email_id: email, broadcast_id: broadcast, to, bounce, failed } = data ?? {}
  return {
    stop: stopped.safeParse({ type, at, address: data?.email, unsubscribed: data?.unsubscribed })
      .data,
    event: input.safeParse({
      type,
      at,
      email,
      broadcast,
      to: to?.[0],
      bounce: bounce?.type,
      detail: bounce?.subType,
      why: failed?.reason,
    }).data,
  }
}

const news = new Map(
  Object.entries({
    'email.sent': 'sent',
    'email.delivery_delayed': 'slow',
    'email.delivered': 'delivered',
    'email.complained': 'spam',
    'email.suppressed': 'refused',
    'email.failed': 'failed',
  }),
)

/** Our word for what happened, or nothing when it changes nothing for us. */
function whatHappened({ type, bounce, detail }: Event) {
  if (type !== 'email.bounced') return news.get(type)
  // A full mailbox or a busy server says nothing about the address.
  if (bounce === 'Permanent') return 'wrong_address'
  return detail === 'MailboxFull' ? 'mailbox_full' : 'refused'
}

export async function POST(request: Request) {
  const secret = env.RESEND_WEBHOOK_SECRET
  if (!secret) return new Response(null, { status: 404 })
  try {
    const signed = await signedBody(request, 'svix', secret)
    if (!signed) return new Response('no', { status: 401 })
    const { stop, event } = read(signed.body)
    if (stop) {
      const { error } = await adminDb.rpc('group_stop', {
        p_address: stop.address,
        p_stopped: true,
        p_at: stop.at,
      })
      if (error) return new Response('no', { status: 500 })
      await leaveContacts(stop.address)
      return new Response('ok')
    }
    const what = event && whatHappened(event)
    if (!event || !what) return new Response('ok')
    const { email, broadcast, to, why } = event
    if (what === 'failed') {
      // One word such as "reached_daily_quota". Anything longer could hold an address.
      logProblem('email.failed', { email, why: /^[a-z_]{1,60}$/.exec(why ?? '')?.[0] })
    }
    const { error } = await adminDb.rpc('email_webhook', {
      p_delivery_id: signed.id,
      p_email: email,
      p_news: what,
      p_at: event.at,
      p_broadcast: broadcast ?? undefined,
      p_address: to ?? undefined,
    })
    // Anything but 200 makes Resend send it again later.
    return error ? new Response('no', { status: 500 }) : new Response('ok')
  } catch (error) {
    logProblem('webhook.resend', { kind: error instanceof Error ? error.name : 'unknown' })
    return new Response('no', { status: 400 })
  }
}
