'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { FilterChip } from '@/components/filter-chip'
import { Form, SubmitButton } from '@/components/form'
import type { ActionResult } from '@/lib/action-result'
import { type DesignKey, designKeys, designs, groups } from '@/lib/certificates/designs'
import { changeDesign } from './actions'
import { groupPart, listOf, newDetails, pictureAddress } from './addresses'
import { PaperPicture } from './paper-picture'

/** `group` is left out while nothing is saved yet. */
export function DesignForm({
  chosen,
  group,
  event,
}: {
  chosen: DesignKey
  group?: number
  event?: number | null
}) {
  const { push } = useRouter()
  const [picked, setPicked] = useState(chosen)
  const [shown, setShown] = useState<(typeof groups)[number] | 'All'>('All')
  return (
    <Form
      action={async ({ design }: { design: DesignKey }): Promise<ActionResult<Route>> => {
        if (!group) return { ok: true, data: newDetails(design, event) }
        const saved = await changeDesign({ id: group, design })
        return saved.ok ? { ok: true, data: groupPart(group, 'details') } : saved
      }}
      onDone={(address) => push(address)}
      actions={
        <>
          <ButtonLink href={listOf()} variant="secondary">
            Cancel
          </ButtonLink>
          <SubmitButton>Next: details</SubmitButton>
        </>
      }
      className="gap-8 tablet:[&>:last-child]:justify-start"
    >
      <div role="group" aria-label="Show designs for" className="flex flex-wrap gap-2">
        {(['All', ...groups] as const).map((one) => (
          <FilterChip key={one} selected={shown === one} onClick={() => setShown(one)}>
            {one}
          </FilterChip>
        ))}
      </div>
      <fieldset data-tour="certificate-designs" className="min-w-0">
        <legend className="sr-only">Design</legend>
        <div className="grid grid-cols-1 gap-6 tablet:grid-cols-2 desktop:grid-cols-3">
          {designKeys.map((key) => (
            <label
              key={key}
              // The picked one always stays in sight.
              hidden={shown !== 'All' && designs[key].group !== shown && key !== picked}
              className="relative grid [&[hidden]]:hidden cursor-pointer grid-cols-1 content-start gap-3 border border-default bg-surface p-3 transition-[border-color] duration-hover hover:border-strong has-checked:border-strong has-checked:outline-1 has-checked:outline-(--kec-border-strong) has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus)"
            >
              <input
                type="radio"
                name="design"
                value={key}
                checked={key === picked}
                onChange={() => setPicked(key)}
                className="peer sr-only"
              />
              <PaperPicture src={pictureAddress({ design: key })} alt="" />
              <span className="flex min-h-7 flex-wrap items-center justify-between gap-2 type-label-lg">
                {designs[key].name}
                {key === picked && (
                  <span aria-hidden>
                    <Badge tone="brand">Picked</Badge>
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </Form>
  )
}
