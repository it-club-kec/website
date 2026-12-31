import 'server-only'
import { uploadedPicture } from '@/lib/media'
import type { RealPhoto } from './person'

type Row = {
  real: { file: string } | null
  /** Chosen in Media, before people had a photo of their own. */
  old: Parameters<typeof uploadedPicture>[0]
}

export function realPhoto({ real, old }: Row): RealPhoto | null {
  if (real) return { src: `/api/people/photo/${real.file}.webp` }
  const picture = uploadedPicture(old)
  return picture && { src: picture.small ?? picture.src }
}
