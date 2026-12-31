import { z } from 'zod'

const id = z.int().positive()
const day = z.iso.date('Choose a day.')
const title = z.string().trim().min(1, 'Give it a name.').max(120, 'Use at most 120 characters.')

export const createSchema = z.union([
  z.strictObject({ event: id }),
  z.strictObject({ title, heldOn: day }),
])
export const albumSchema = z.strictObject({ id })
export const saveSchema = z.strictObject({
  id,
  version: z.int().min(0),
  title,
  summary: z.string().trim().max(200, 'Use at most 200 characters.'),
  heldOn: day,
  /** Shows the album in the gallery. */
  show: z.boolean(),
  /** The people in `photos` said yes. */
  agreed: z.boolean(),
  photos: z.array(id).max(500),
})
export const addSchema = z.strictObject({ album: id, pictures: z.array(id).min(1).max(50) })
export const orderSchema = z.strictObject({ album: id, photos: z.array(id).max(500) })
export const photoSchema = z.strictObject({ photo: id })
