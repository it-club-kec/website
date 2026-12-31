type Values = Record<string, unknown>

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Which values differ. */
export const changedKeys = <T extends Values>(before: T, after: T) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => !same(before[key], after[key]),
  ) as (keyof T & string)[]

/**
 * Two people edited the same thing, and the other one saved first. What only they changed is taken
 * over. What I changed stays as I typed it, and `both` names the parts that we both changed.
 *
 * `loaded` came from the server when I started and `theirs` is there now. `first` is what my form
 * held before I typed and `mine` is what it holds now. A form can write the same value in another
 * way than the server, so each pair is compared only with itself. `before` are the parts I changed
 * before an earlier merge, when the form started again with my words in it.
 */
export function mergeEdits<T extends Values>({
  loaded,
  theirs,
  first,
  mine,
  before = [],
}: Record<'loaded' | 'theirs' | 'first' | 'mine', T> & { before?: (keyof T & string)[] }) {
  const iChanged = [...new Set([...before, ...changedKeys(first, mine)])]
  const theyChanged = changedKeys(loaded, theirs)
  const values = { ...theirs }
  for (const key of iChanged) values[key] = mine[key]
  const both = iChanged.filter((key) => theyChanged.includes(key) && !same(mine[key], theirs[key]))
  return { values, both, iChanged }
}
