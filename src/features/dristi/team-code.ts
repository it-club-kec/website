/** No I, L, O and U, so nobody mixes up two letters on a paper or on a screen. */
export const codeLetters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** What people type: small letters, spaces instead of lines, an O for a zero. */
export const plainCode = (typed: string) =>
  typed
    .toUpperCase()
    .replace(/[\s\p{Pd}_]/gu, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')

export const isPlainCode = (code: string) => /^[0-9A-HJKMNP-TV-Z]{12}$/.test(code)

/** K7QM-2XHD-94TB */
export const showCode = (plain: string) => plain.replace(/(.{4})(?=.)/g, '$1-')
