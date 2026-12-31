import { vi } from 'vitest'
import { tag } from './sql'

/** Stands in for one browser: its cookies and its internet address. */
export const browser = {
  cookies: new Map<string, string>(),
  /** How each cookie was set the last time. */
  options: new Map<string, object | undefined>(),
  address: '192.0.2.1',
  headers: {},
}
/** Nobody else has it, so its limits start at zero. */
export const newAddress = () => `2001:db8::${tag().replace(/(....)(....)../, '$1:$2')}`
/** What the site still does after its answer. */
export const later: Promise<unknown>[] = []

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = browser.cookies.get(name)
      return value === undefined ? undefined : { name, value }
    },
    getAll: () => [...browser.cookies].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: object) => {
      browser.options.set(name, options)
      return value ? browser.cookies.set(name, value) : browser.cookies.delete(name)
    },
    // Like Next: until the next request it is still in the list, but empty.
    delete: (cookie: string | { name: string }) =>
      browser.cookies.set(typeof cookie === 'string' ? cookie : cookie.name, ''),
  }),
  headers: async () => new Headers({ 'x-real-ip': browser.address, ...browser.headers }),
}))
vi.mock('next/server', async (load) => ({
  ...(await load<typeof import('next/server')>()),
  connection: async () => {},
  after: (work: () => Promise<unknown>) => later.push(work()),
}))
// React's cache() lives for one request. Outside a request it must not remember anything.
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  cache: <T>(work: T) => work,
}))
// Vitest runs a cached function as a plain one, so its cache settings have nothing to act on.
vi.mock('next/cache', () => ({
  io: async () => {},
  refresh: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  updateTag: vi.fn(),
  revalidateTag: vi.fn(),
}))
