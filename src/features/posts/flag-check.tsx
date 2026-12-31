'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Icon } from '@/components/icon'

/** Only their SHA-256, so the file of this page does not give them away. */
const flags = [
  {
    place: 'In the console',
    hash: 'e09672718d40ce5e688dd27478f996fb7de0ad0cd4b5c2eed1028e47e76a858b',
  },
  {
    place: 'Behind a hidden link',
    hash: 'd59d30e6f5fa227a7d5b06923b7d9b392e035119711778d39df1c4ac1741cf80',
  },
  {
    place: 'In the source code',
    hash: 'ae2662e1cfd61837f789408f50b0e890ab0fa263ff3b11952a868cdb8ce58523',
  },
]

async function hashOf(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function FlagCheck() {
  const [found, setFound] = useState<number[]>([])
  const [error, setError] = useState<string>()
  const [news, setNews] = useState('')

  useEffect(() => {
    // The first level of the game: this is what players look for.
    // eslint-disable-next-line no-console
    console.log(
      '%cHello, curious one!%c\nMost visitors never see this. Here is your first flag: KEC{the_console_talks}',
      'font-size: 24px; font-weight: bold',
      '',
    )
  }, [])

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const typed = String(new FormData(form).get('flag')).trim()
    const hash = await hashOf(typed)
    const index = flags.findIndex((flag) => flag.hash === hash)
    if (index === -1) {
      setNews('')
      setError(
        /^KEC\{.+\}$/.test(typed)
          ? 'This is not one of the three. Look again.'
          : 'A flag looks like KEC{some_words}, with the brackets.',
      )
      return
    }
    const all = found.includes(index) ? found : [...found, index]
    setFound(all)
    setError(undefined)
    setNews(
      all.length === flags.length
        ? 'All three! You just finished your first CTF.'
        : found.includes(index)
          ? 'You had this one already.'
          : `That is a flag! ${all.length} of ${flags.length}.`,
    )
    form.reset()
  }

  return (
    <>
      <ul className="grid grid-cols-1 gap-2">
        {flags.map(({ place }, index) => {
          const isFound = found.includes(index)
          return (
            <li key={place} className="flex items-center gap-3 type-label-lg">
              <Icon
                name={isFound ? 'check-circle' : 'security'}
                className={isFound ? 'text-accent' : 'text-muted'}
              />
              <span>
                {place}
                <span className="font-normal text-muted">{isFound ? ', found' : ', not yet'}</span>
              </span>
            </li>
          )
        })}
      </ul>
      <form onSubmit={check} noValidate className="flex flex-col gap-4 tablet:flex-row">
        <Field
          label="Flag"
          name="flag"
          placeholder="KEC{...}"
          error={error}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={100}
          className="min-w-0 flex-1"
        />
        <Button type="submit" className="tablet:mt-7 tablet:self-start">
          Check it
        </Button>
      </form>
      <p role="status" className="type-label-lg empty:hidden">
        {news}
      </p>
    </>
  )
}
