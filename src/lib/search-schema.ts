import { z } from 'zod'
import { searchWords } from './search-words'

/** What `PrivateSearch` sends. */
export const findSchema = z.strictObject({
  words: z.string().max(200).transform(searchWords).pipe(z.string().min(1)),
})
/** Typing asks again after every pause. */
export const findLimit = { max: 120, seconds: 60 }
export const mostFound = 50
