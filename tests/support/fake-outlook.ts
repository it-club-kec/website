import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const refusals = {
  'is busy': [429, 'ApplicationThrottled'],
  'is over its limit': [429, 'ErrorExceededMessageLimit'],
  'does not know the person': [400, 'ErrorInvalidRecipients'],
  'has no right to send': [403, 'ErrorAccessDenied'],
  'has no such mailbox': [404, 'ErrorInvalidUser'],
  'forgot our login': [401, 'InvalidAuthenticationToken'],
  'takes it and answers 500': [500, 'InternalServerError'],
} as const

type Behaviour =
  | keyof typeof refusals
  | 'ok'
  | 'takes it and never answers'
  | 'takes it and dies'
  | 'login says no'
  | 'login is down'

/** Stands in for the login of Microsoft and for Graph on this computer. */
export async function startFakeOutlook() {
  const state = {
    url: '',
    /** What it does with the next requests, one each. Then it is "ok" again. */
    next: [] as Behaviour[],
    retryAfter: 1,
    lifetime: 3599,
    logins: [] as URLSearchParams[],
    requests: [] as { path: string; token: string; type: string; raw: string }[],
    arrived: [] as string[],
    stop: () => {
      server.closeAllConnections()
      server.close()
    },
  }
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const piece of request) body += piece
    const answer = (status: number, json?: object) => {
      response.writeHead(status, {
        'Content-Type': 'application/json',
        ...(status === 429 && { 'Retry-After': String(state.retryAfter) }),
      })
      response.end(json && JSON.stringify(json))
    }
    const path = request.url ?? ''
    if (path.endsWith('/oauth2/v2.0/token')) {
      state.logins.push(new URLSearchParams(body))
      if (state.next[0] === 'login says no') {
        state.next.shift()
        return answer(401, {
          error: 'invalid_client',
          error_description: 'AADSTS7000222: The secret made-up-secret has expired.',
          error_codes: [7000222],
        })
      }
      if (state.next[0] === 'login is down') {
        state.next.shift()
        return answer(503)
      }
      const access_token = `token-${state.logins.length}`
      return answer(200, { token_type: 'Bearer', expires_in: state.lifetime, access_token })
    }
    const raw = Buffer.from(body, 'base64').toString()
    const { authorization = '', 'content-type': type = '' } = request.headers
    state.requests.push({ path, token: authorization, type, raw })
    const does = state.next.shift() ?? 'ok'
    if (does in refusals) {
      const [status, code] = refusals[does as keyof typeof refusals]
      if (status === 500) state.arrived.push(raw)
      return answer(status, { error: { code, message: 'About test.person@example.com' } })
    }
    state.arrived.push(raw)
    if (does === 'takes it and never answers') return
    if (does === 'takes it and dies') return request.socket.destroy()
    answer(202)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  state.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return state
}
