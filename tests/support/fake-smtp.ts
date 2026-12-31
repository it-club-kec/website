import { createServer, connect, type AddressInfo, type Socket } from 'node:net'

type Behaviour =
  | 'ok'
  | 'breaks before the letter'
  | 'breaks after the letter'
  | 'never answers the letter'
  | 'refuses the password'
  | 'does not know the person'
  | 'is over its daily limit'
  | 'is busy'

/** Stands in for Gmail on this computer, without encryption. It answers slowly in small pieces, like a network. */
export async function startFakeSmtp() {
  const state = {
    next: [] as Behaviour[],
    logins: [] as string[],
    arrived: [] as { from: string; to: string; raw: string }[],
    connect: () => connect((server.address() as AddressInfo).port, '127.0.0.1'),
    stop: () => {
      for (const socket of open) socket.destroy()
      server.close()
    },
  }
  const open = new Set<Socket>()
  const server = createServer((socket) => {
    open.add(socket)
    socket.on('close', () => open.delete(socket))
    socket.on('error', () => {})
    const how = state.next.shift() ?? 'ok'
    const say = (words: string) => socket.write(`${words}\r\n`)
    let from = ''
    let to = ''
    let text = ''
    let isLetter = false
    say('220 smtp.example ready')
    socket.on('data', (chunk) => {
      text += chunk.toString('latin1')
      for (;;) {
        const end = text.indexOf(isLetter ? '\r\n.\r\n' : '\r\n')
        if (end < 0) return
        const line = text.slice(0, end)
        text = text.slice(end + (isLetter ? 5 : 2))
        if (isLetter) {
          isLetter = false
          state.arrived.push({ from, to, raw: `${line}\r\n` })
          if (how === 'breaks after the letter') return void socket.destroy()
          if (how === 'never answers the letter') return
          say('250 2.0.0 OK')
        } else if (line.startsWith('EHLO')) {
          socket.write('250-smtp.example\r\n250-SI')
          setTimeout(() => say('ZE 35882577\r\n250 AUTH PLAIN'), 5)
        } else if (line.startsWith('AUTH PLAIN ')) {
          state.logins.push(Buffer.from(line.slice(11), 'base64').toString())
          say(how === 'refuses the password' ? '535-5.7.8 No\r\n535 5.7.8 No' : '235 2.7.0 Hello')
        } else if (line.startsWith('MAIL FROM:')) {
          from = line.slice(10)
          say(how === 'is over its daily limit' ? '550 5.4.5 Daily limit' : '250 2.1.0 OK')
        } else if (line.startsWith('RCPT TO:')) {
          to = line.slice(8)
          if (how === 'does not know the person') say(`550 5.1.1 ${to} does not exist`)
          else if (how === 'is busy') say('451 4.3.0 Later')
          else say('250 2.1.5 OK')
        } else if (line === 'DATA') {
          if (how === 'breaks before the letter') return void socket.destroy()
          isLetter = true
          say('354 Go ahead')
        } else if (line === 'QUIT') socket.end('221 Bye\r\n')
      }
    })
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  return state
}
