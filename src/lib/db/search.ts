import 'server-only'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { fromNepalInput } from '@/lib/time'
import { must } from './must'

/** In a pattern of Postgres these signs mean something. Here they are only letters. */
const plain = (word: string) => word.replace(/[\\^$.|?*+()[\]{}]/g, '\\$&')
const quoted = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`

type Facts = {
  /** Columns with text. */
  texts: string[]
  /** Columns with a day. They are found by their year in Nepal. */
  days?: string[]
  /** Columns with a key, and the word that people see for it. A word finds them by its start. */
  names?: Record<string, Record<string, string>>
}

/** One `.or()` for each word, because every word has to stand somewhere. */
export const wordFilters = (words: string, { texts, days = [], names = {} }: Facts) =>
  words
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      const year = /^20\d\d$/.test(word) ? Number(word) : undefined
      const start = (of: number) => quoted(fromNepalInput(`${of}-01-01`, '00:00'))
      const keys = Object.entries(names).flatMap(([column, labels]) =>
        Object.keys(labels)
          .filter((key) => labels[key]?.toLowerCase().startsWith(word.toLowerCase()))
          .map((key) => `${column}.eq.${quoted(key)}`),
      )
      return [
        ...texts.map((column) => `${column}.imatch.${quoted(plain(word))}`),
        ...(year
          ? days.map(
              (column) => `and(${column}.gte.${start(year)},${column}.lt.${start(year + 1)})`,
            )
          : []),
        ...keys,
      ].join(',')
    })

/** For a list with `count: 'exact'`. Past the last page there is nothing, and the database calls that an error. */
export function countedRows<Row>(answer: PostgrestSingleResponse<Row[]>) {
  if (answer.error?.code === 'PGRST103') return { rows: [], total: 0 }
  return { rows: must(answer), total: answer.count ?? 0 }
}
