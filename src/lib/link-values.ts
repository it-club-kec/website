/** Reads a private link in the browser: `linkValues(location.hash)`. The server checks every value. */
export function linkValues(hash: string) {
  const values = new URLSearchParams(hash.replace(/^#/, ''))
  return {
    id: values.get('id') ?? '',
    version: Number(values.get('version')),
    code: values.get('code') ?? '',
  }
}
