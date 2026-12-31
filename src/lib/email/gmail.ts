import 'server-only'
import { createHash } from 'node:crypto'
import type { Socket } from 'node:net'
import { connect as connectTls } from 'node:tls'
import { env } from '../env'
import { mimeMessage, plainAddress, sender } from './mime'
import type { Delivery, Provider } from './provider'
import { replyTo, topicOf } from './reply-to'

const server = 'smtp.gmail.com'

/** The server said something else than we need. `code` is the number of SMTP, its words can hold an address. */
class Refusal extends Error {
  constructor(
    readonly code: number,
    readonly detail: string,
  ) {
    super('refused')
  }
}

/** Reads whole answers. "250-" says that more lines follow, "250 " is the last one. */
function answers(socket: Socket) {
  let text = ''
  let broken: Error | undefined
  let wake = () => {}
  const stop = (error?: Error) => {
    broken ??= error ?? new Error('closed')
    wake()
  }
  socket.on('data', (chunk: Buffer) => {
    text += chunk.toString('latin1')
    if (text.length > 64_000) socket.destroy(new Error('too long'))
    wake()
  })
  socket.on('error', stop)
  socket.on('close', () => stop())
  return async function next(...allowed: number[]) {
    for (;;) {
      const found = /^(?:\d{3}-.*\r?\n)*(\d{3})(?: (.*))?\r?\n/.exec(text)
      if (found) {
        text = text.slice(found[0].length)
        const code = Number(found[1])
        if (allowed.includes(code)) return
        throw new Refusal(code, /^\d\.\d{1,3}\.\d{1,3}/.exec(found[2] ?? '')?.[0] ?? '')
      }
      if (broken) throw broken
      await new Promise<void>((done) => (wake = done))
    }
  }
}

/**
 * One email through the club's mailbox. Gmail knows no keys, so after the last dot a lost connection
 * means "unclear", and nobody may repeat it. Before the last dot nothing was sent.
 */
export function gmail({
  user,
  password,
  connect = () => connectTls({ host: server, port: 465, servername: server }),
}: {
  user: string
  password: string
  connect?: () => Socket
}): Provider {
  return async (
    { key, kind, to, subject, html, text, attachments },
    limitMs,
  ): Promise<Delivery> => {
    if (!plainAddress(to)) return { state: 'refused', note: 'Gmail cannot write to this address.' }
    const hash = createHash('sha256').update(key).digest('hex').slice(0, 32)
    const id = `${hash}@${user.split('@')[1]}`
    const { name } = sender(env.EMAIL_FROM)
    const from = `${name} <${user}>`
    const message = mimeMessage({
      from,
      to,
      replyTo: replyTo(topicOf(kind)),
      id,
      at: new Date(),
      subject,
      html,
      text,
      attachments,
    })

    const socket = connect()
    const timer = setTimeout(() => socket.destroy(new Error('too slow')), limitMs)
    const next = answers(socket)
    const say = (line: string) => void socket.write(`${line}\r\n`)
    let step: 'login' | 'letter' | 'sent' = 'login'
    try {
      await next(220)
      say('EHLO [127.0.0.1]')
      await next(250)
      say(`AUTH PLAIN ${Buffer.from(`\0${user}\0${password}`).toString('base64')}`)
      await next(235)
      step = 'letter'
      say(`MAIL FROM:<${user}>`)
      await next(250)
      say(`RCPT TO:<${to}>`)
      await next(250, 251)
      say('DATA')
      await next(354)
      step = 'sent'
      say(`${message}.`)
      await next(250)
      socket.end('QUIT\r\n')
      return { state: 'sent', id }
    } catch (error) {
      if (!(error instanceof Refusal)) {
        return step === 'sent'
          ? { state: 'unclear', note: 'The connection to Gmail broke at the last moment.' }
          : { state: 'busy', note: 'Gmail could not be reached.' }
      }
      const { code, detail } = error
      const note = `Gmail answered ${code} ${detail}`.trim()
      if (step === 'login') return { state: code >= 500 ? 'no_access' : 'busy', note }
      // 5.4.5 is "daily limit". Everything else with 4 at the front may work later.
      if (detail === '5.4.5') return { state: 'full', note }
      return { state: code >= 500 ? 'refused' : 'busy', note }
    } finally {
      clearTimeout(timer)
      if (!socket.writableEnded) socket.destroy()
    }
  }
}
