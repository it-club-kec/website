import { createClient } from '@supabase/supabase-js'
import { sql } from './sql'

export const filesOf = (bucket: string) => {
  const { SUPABASE_URL = '', SUPABASE_SECRET_KEY = '' } = process.env
  const auth = { persistSession: false, autoRefreshToken: false }
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth }).storage.from(bucket)
}

type Storage = { bucket: string; path: string }

/** Both files of a picture whose row is gone, and the job that would delete them later. */
export async function removeFiles(id: string, { bucket, path }: Storage) {
  sql(`delete from private.jobs where idempotency_key = 'files.delete/media/${id}'`)
  await filesOf(bucket).remove([path, path.replace('.webp', '-small.webp')])
}

/** Removes the pictures of one test run, with both files. `like` is a part of their description. */
export async function removePictures(like: string) {
  const gone = sql(`delete from public.media where alt like '%${like}%' returning id, bucket, path`)
  for (const line of gone.split('\n').filter(Boolean)) {
    const [id = '', bucket = '', path = ''] = line.split('|')
    await removeFiles(id, { bucket, path })
  }
}
