/** Errors of a connection that never stood, so nothing was sent. */
const neverArrived = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
])

export const valueIn = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined

export const textIn = (value: unknown, name: string) => {
  const found = valueIn(value, name)
  return typeof found === 'string' ? found : ''
}

export const isUnreachable = (error: unknown) =>
  neverArrived.has(textIn(error instanceof Error ? error.cause : undefined, 'code'))
