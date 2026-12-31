import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import type { z } from 'zod'
import { ActionProblem, type ActionResult } from './action-result'
import { kinds } from './ai/kinds'
import {
  currentAccount,
  requireStaff,
  type Account,
  type Allowed,
  type Right,
  type Role,
  type Staff,
} from './auth/staff'
import { acting } from './db/acting'
import { adminDb, type AdminDb } from './db/admin'
import { DatabaseError } from './db/must'
import { sessionDb, type SessionDb } from './db/session'
import { brokenLimit, visitorAddress, type Limit } from './limits'
import { logProblem } from './log'
import { isHuman } from './turnstile'

/** For a helper of an action. Only `publicAction` hands out the client itself. */
export type { AdminDb }

type StaffWork<Input extends z.ZodType, Data> = {
  name: string
  input: Input
  limit?: { max: number; seconds: number }
  run: (context: { values: z.output<Input>; staff: Staff; db: SessionDb }) => Promise<Data>
} & ({ right: Right | readonly Right[] } | { roles: readonly Role[] })

/** Who asks. It throws for somebody who is not allowed. */
type Asker = (allowed: Allowed) => Promise<{ staff: Staff; db: SessionDb }>
const byLogin: Asker = async (allowed) => ({
  staff: await requireStaff(allowed),
  db: await sessionDb(),
})

/** The work of an action without the browser: the same input rules, limits and answers for every `Asker`. */
export async function doStaffWork<Input extends z.ZodType, Data>(
  work: StaffWork<Input, Data>,
  raw: unknown,
  ask: Asker,
): Promise<ActionResult<Data>> {
  const { name, input, limit = { max: 60, seconds: 60 }, run } = work
  return answer(name, async () => {
    if (acting.getStore() && (kinds as Record<string, string>)[name] === 'person') {
      throw new ActionProblem('not_allowed')
    }
    const { staff, db } = await ask('right' in work ? work : work.roles)
    const values = parse(input, raw)
    await stayWithin([{ key: `${name}:${staff.userId}`, ...limit }])
    return run({ values, staff, db })
  })
}

/** For staff. `db` acts as that person, so the database checks the rules a second time. */
export const staffAction =
  <Input extends z.ZodType, Data>(work: StaffWork<Input, Data>) =>
  (raw: z.input<Input>) =>
    doStaffWork(work, raw, byLogin)

/** For everybody with an account, also while they wait for a role. Change only their own account in `run`. */
export function accountAction<Input extends z.ZodType, Data>(options: {
  name: string
  input: Input
  limits?: { max: number; seconds: number }[]
  run: (context: { values: z.output<Input>; account: Account; db: SessionDb }) => Promise<Data>
}) {
  const { name, input, limits = [{ max: 20, seconds: 60 }], run } = options
  return (raw: z.input<Input>): Promise<ActionResult<Data>> =>
    answer(name, async () => {
      const account = await currentAccount()
      if (!account) throw new ActionProblem('login')
      const values = parse(input, raw)
      await stayWithin(limits.map((l) => ({ ...l, key: `${name}:${l.seconds}:${account.userId}` })))
      return run({ values, account, db: await sessionDb() })
    })
}

/**
 * For visitors without an account. Call one narrow database function in `run`, nothing wider.
 * A whole campus can share one address. So `limits` count only tries that a person sent: a bot
 * without a token meets the loose limit and the human check first, and uses up nobody's place.
 * `loose` is that first limit: tries of one address in a minute.
 */
export function publicAction<Input extends z.ZodType, Data>(options: {
  name: string
  input: Input
  limits: (values: z.output<Input>, address: string) => Limit[]
  loose?: number
  /** False only where a secret code in `values` opens one thing to read, or where only the cookie of this browser goes. */
  askHuman?: boolean
  run: (context: { values: z.output<Input>; db: AdminDb }) => Promise<Data>
}) {
  const { name, input, limits, loose = 600, askHuman = true, run } = options
  return (raw: z.input<Input>, humanToken?: string): Promise<ActionResult<Data>> =>
    answer(name, async () => {
      const values = parse(input, raw)
      const address = await visitorAddress()
      await stayWithin([{ key: `${name}:any:${address}`, max: loose, seconds: 60 }])
      if (askHuman && !(await isHuman(humanToken, address))) {
        throw new ActionProblem('refused', 'We could not check that you are a person. Try again.')
      }
      await stayWithin(limits(values, address).map((l) => ({ ...l, key: `${name}:${l.key}` })))
      return run({ values, db: adminDb })
    })
}

function parse<Input extends z.ZodType>(input: Input, raw: unknown): z.output<Input> {
  const result = input.safeParse(raw)
  if (result.success) return result.data
  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message
  throw new ActionProblem('invalid', undefined, fields)
}

async function stayWithin(limits: Limit[]) {
  const broken = await brokenLimit(limits)
  if (broken) throw new ActionProblem('too_many', `Too many tries. ${waitFor(broken.seconds)}`)
}

function waitFor(seconds: number) {
  if (seconds <= 60) return 'Wait a minute and try again.'
  if (seconds < 60 * 60) return `Try again in ${Math.ceil(seconds / 60)} minutes.`
  return 'Try again in an hour.'
}

async function answer<Data>(name: string, work: () => Promise<Data>): Promise<ActionResult<Data>> {
  try {
    return { ok: true, data: await work() }
  } catch (error) {
    unstable_rethrow(error)
    const known = error instanceof ActionProblem ? error : fromDatabase(error)
    if (!known) {
      logProblem(name, {
        kind: error instanceof Error ? error.name : 'unknown',
        code: error instanceof DatabaseError ? error.code || 'no answer' : undefined,
      })
    }
    const { problem, message, fields } = known ?? new ActionProblem('failed')
    return { ok: false, problem, message, ...(fields && { fields }) }
  }
}

function fromDatabase(error: unknown) {
  if (!(error instanceof DatabaseError)) return null
  if (error.code === '42501') return new ActionProblem('not_allowed')
  if (error.message === 'stale_version') return new ActionProblem('changed')
  if (error.message === 'switched_off') {
    return new ActionProblem(
      'refused',
      'The club switched this off for now. Please try again later.',
    )
  }
  if (error.message === 'too_many_connections') {
    return new ActionProblem('refused', 'You have ten AI tools. Disconnect one in Settings first.')
  }
  if (error.message === 'last_super_admin') {
    return new ActionProblem(
      'refused',
      'The site needs one super admin who can log in. Another super admin has to set up the authenticator app first.',
    )
  }
  if (error.message === 'only_super_admin') {
    return new ActionProblem('refused', 'Only a super admin can make, change or remove an admin.')
  }
  if (error.message === 'not_your_right') {
    return new ActionProblem('refused', 'You can only give rights that you have yourself.')
  }
  if (error.message === 'own_account') {
    return new ActionProblem(
      'refused',
      'You cannot do this to yourself. Another super admin has to do it.',
    )
  }
  if (error.code === '23505') return new ActionProblem('refused', 'This is already in use.')
  return null
}
