const pattern = /^cloudinary:\/\/(\d+):([\w-]+)@([a-z0-9][a-z0-9_-]*)$/i

/** `cloudinary://key:secret@cloud`, as their dashboard shows it. The name of the cloud is public, the rest is not. */
export function readCloudinaryUrl(value: string | undefined) {
  const [, key, secret, cloud] = pattern.exec(value ?? '') ?? []
  return key && secret && cloud ? { key, secret, cloud } : null
}

/** Our photos are the only thing the pages may load from there. */
export const photoFolder = (cloud: string) => `https://res.cloudinary.com/${cloud}/image/upload/`
