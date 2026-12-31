import { SearchField } from '@/components/search-field'

/** A plain form, so searching works before and without JavaScript. */
export function SearchForm({
  label,
  words,
  className,
}: {
  label: string
  words?: string
  className?: string
}) {
  return (
    <form action="/search" role="search" className={className}>
      <SearchField name="q" label={label} defaultValue={words} maxLength={80} />
    </form>
  )
}
