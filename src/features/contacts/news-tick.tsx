'use client'

import { useEffect, useState, type ComponentType } from 'react'
import { Checkbox } from '@/components/choice'
import type { NewsInput } from './schema'

type Fields = ComponentType<{ askClass: boolean; askPhone: boolean; typed?: NewsInput }>

/**
 * The box for the contact list, for a public form. Put it before `HumanCheck` and add `newsFields` to the
 * schema of the form. It is never ticked from the start: that would not be a yes.
 */
export function NewsTick({
  askClass = true,
  askPhone = true,
  typed,
}: {
  askClass?: boolean
  askPhone?: boolean
  typed?: NewsInput
}) {
  const [isTicked, setIsTicked] = useState(typed?.news ?? false)
  const [Fields, setFields] = useState<Fields>()
  // If the fields cannot load, the tick alone is enough. Nobody has to fill them in.
  useEffect(() => {
    if (!isTicked) return
    import('./news-fields').then(
      ({ NewsFields }) => setFields(() => NewsFields),
      () => {},
    )
  }, [isTicked])
  return (
    <>
      <Checkbox
        name="news"
        label="Tell me about future events and hackathons"
        hint="You can leave with one press in any email."
        checked={isTicked}
        onChange={(event) => setIsTicked(event.target.checked)}
      />
      {isTicked && Fields && <Fields askClass={askClass} askPhone={askPhone} typed={typed} />}
    </>
  )
}
