/** The size is always known, so the page never jumps. `small` is at most 640 px wide, and drawings have none. */
export type Picture = { src: string; width: number; height: number; alt: string; small?: string }

/** Drawn covers live in public/art/covers and are decoration, so they have no description. */
export const drawnCover = (key: string | null): Picture => ({
  src: `/art/covers/${key ?? 'general-color'}.svg`,
  width: 384,
  height: 216,
  alt: '',
})

/** The small copy stands next to the full picture. */
export const smallOf = (address: string) => address.replace(/\.webp$/, '-small.webp')
