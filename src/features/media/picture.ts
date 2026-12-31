import type { Picture } from '@/lib/picture'

/** An uploaded picture that an editor can save by its ID. */
export type SitePicture = Picture & { id: number }

/** `wasThere`: the same person uploaded this file before, and its old description stays. */
export type Uploaded = SitePicture & { wasThere?: boolean }

export type PictureUse = { kind: string; title: string | null; isPublic: boolean }

/** A picture on the Media page. `isMine` is false when the person may only look at it. */
export type MediaCard = SitePicture & {
  addedAt: string
  version: number
  isMine: boolean
  /** The day it is deleted for good, when it is in the trash. */
  goneOn: string | null
}
