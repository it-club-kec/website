export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(
  /\/+$/,
  '',
)
export const googleCode = process.env.NEXT_PUBLIC_GOOGLE_CODE || undefined
export const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined

/** A new address with every change. A browser that kept the old file would not show the new icons and mascots. */
export const iconsFile = `/icons.svg?v=${process.env.ICONS_VERSION ?? 'dev'}`
export const yakFile = (name: string) =>
  `/art/yak/${name}.svg?v=${process.env.YAKS_VERSION ?? 'dev'}`
