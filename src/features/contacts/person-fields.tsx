import { ChipGroup } from '@/components/choice'
import { Field } from '@/components/field'
import { interestOptions } from './contact'

type Person = { phone: string; college: string; class: string; interests: string[] }

export function PersonFields({ person }: { person?: Person }) {
  return (
    <>
      <Field
        label="Phone"
        name="phone"
        type="tel"
        autoComplete="off"
        defaultValue={person?.phone}
      />
      <Field
        label="College or school"
        name="college"
        maxLength={80}
        autoComplete="off"
        defaultValue={person?.college}
      />
      <Field
        label="Class, semester or grade"
        name="class"
        placeholder="Semester 3"
        maxLength={40}
        autoComplete="off"
        defaultValue={person?.class}
      />
      <ChipGroup
        label="Interested in"
        name="interests"
        options={interestOptions}
        defaultValue={person?.interests}
        hint="Without a choice they hear about everything."
      />
    </>
  )
}
