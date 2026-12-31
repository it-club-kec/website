import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { vi } from 'vitest'

type Behaviour =
  'ok' | 'is down' | 'says too many' | 'takes it and never answers' | 'answers nonsense'

/** Stands in for Cloudinary on this computer. It checks the signature itself, as the real one does. */
export async function startFakeCloudinary({ cloud = '', key = '', secret = '' }) {
  const state = {
    secret,
    photos: new Map<string, Buffer>(),
    /** What it deleted, and whether its copies around the world went too. */
    deleted: [] as string[],
    requests: [] as { action: string; values: Record<string, string> }[],
    /** What it does with the next requests, one each. Then it is "ok" again. */
    next: [] as Behaviour[],
    stop: () => {
      server.closeAllConnections()
      server.close()
    },
    address: '',
  }
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk)
    const headers = { 'Content-Type': String(request.headers['content-type']) }
    const form = await new Response(Buffer.concat(chunks), { headers }).formData()
    const file = form.get('file')
    form.delete('file')
    const values = Object.fromEntries(form) as Record<string, string>
    const action = request.url?.split('/').at(-1) ?? ''
    state.requests.push({ action, values })
    const answer = (status: number, body: object | string) => {
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(typeof body === 'string' ? body : JSON.stringify(body))
    }
    const behaviour = state.next.shift() ?? 'ok'
    if (behaviour === 'is down') return answer(500, { error: { message: 'Down' } })
    if (behaviour === 'says too many') return answer(420, { error: { message: 'Rate Limited' } })

    const { signature, api_key, ...signed } = values
    const text = Object.keys(signed)
      .sort()
      .map((name) => `${name}=${signed[name]}`)
      .join('&')
    const right = createHash('sha256')
      .update(text + state.secret)
      .digest('hex')
    if (
      request.url !== `/v1_1/${cloud}/image/${action}` ||
      api_key !== key ||
      signature !== right
    ) {
      return answer(401, { error: { message: `Invalid Signature. String to sign - '${text}'.` } })
    }
    if (Math.abs(Date.now() / 1000 - Number(signed.timestamp)) > 3600) {
      return answer(400, { error: { message: 'Stale request' } })
    }

    const name = signed.public_id!
    let result: object
    if (action === 'upload' && file instanceof File) {
      state.photos.set(name, Buffer.from(await file.arrayBuffer()))
      result = { public_id: name, version: 1 }
    } else {
      const wasThere = state.photos.delete(name)
      state.deleted.push(`${name}${signed.invalidate === 'true' ? ' everywhere' : ''}`)
      result = { result: wasThere ? 'ok' : 'not found' }
    }
    if (behaviour === 'takes it and never answers') return request.socket.destroy()
    answer(200, behaviour === 'answers nonsense' ? 'not json' : result)
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  state.address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const send = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const to = String(input instanceof Request ? input.url : input)
    if (!/^https:\/\/[^/]*cloudinary\.com\//.test(to)) return send(input, init)
    return send(to.replace('https://api.cloudinary.com', state.address), init)
  })
  return state
}
