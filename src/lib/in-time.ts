/** The server did not say anything for so long that nobody should wait any more. */
export class NoAnswer extends Error {}

/** A request can hang for ever, and then nothing after it is sent. */
export function inTime<T>(work: Promise<T>, most = 30_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new NoAnswer('No answer from the server.')), most)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
