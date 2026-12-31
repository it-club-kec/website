import type { PostgrestError, PostgrestSingleResponse } from '@supabase/supabase-js'

export class DatabaseError extends Error {
  readonly code: string
  constructor(error: Pick<PostgrestError, 'code' | 'message'>) {
    super(error.message)
    this.name = 'DatabaseError'
    this.code = error.code
  }
}

/** Supabase returns errors instead of throwing them, so a forgotten check would look like "no rows". */
export function must<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw new DatabaseError(result.error)
  return result.data
}

/**
 * Asks once more when two people were in each other's way. The database then took back everything
 * that one of them did, so nothing happens twice.
 */
export async function mustOnceMore<T>(ask: () => PromiseLike<PostgrestSingleResponse<T>>) {
  const first = await ask()
  return must(first.error?.code === '40P01' ? await ask() : first)
}
