import { storable } from './storable'

export const mostLetters = 100
/** Every word makes the question to the database longer, and that has a limit. */
const mostWords = 10

/** The same words typed in another way are the same search, in the browser and on the server. */
export const searchWords = (typed: unknown) =>
  typeof typed === 'string'
    ? storable(typed.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, mostLetters))
        .trim()
        .split(' ')
        .slice(0, mostWords)
        .join(' ')
    : ''
