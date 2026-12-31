import { ChipGroup } from '@/components/choice'
import { Field } from '@/components/field'
import { interestOptions } from './contact'
import type { NewsInput } from './schema'

/** Nobody has to fill these in. Loaded only after the tick, see `NewsTick`. */
export function NewsFields({
  askClass,
  askPhone,
  typed,
}: {
  askClass: boolean
  askPhone: boolean
  typed?: NewsInput
}) {
  return (
    <>
      <ChipGroup
        label="Tell me about"
        name="newsInterests"
        options={interestOptions}
        defaultValue={typed?.newsInterests}
      />
      {askPhone && (
        <Field
          label="Phone"
          name="newsPhone"
          type="tel"
          autoComplete="tel"
          hint="You can leave this empty."
          defaultValue={typed?.newsPhone}
        />
      )}
      <Field
        label="College or school"
        name="newsCollege"
        placeholder="KEC"
        autoComplete="organization"
        maxLength={80}
        defaultValue={typed?.newsCollege}
      />
      {askClass && (
        <Field
          label="Semester or grade"
          name="newsClass"
          placeholder="Semester 3"
          autoComplete="off"
          maxLength={40}
          defaultValue={typed?.newsClass}
        />
      )}
    </>
  )
}
