import 'server-only'

type Safe = string | number | boolean | null | undefined

/** Never pass an email, name, code, flag or token. Everything here can be read later. */
export function logProblem(action: string, details: Record<string, Safe> = {}) {
  console.error(JSON.stringify({ level: 'error', action, ...details }))
}
