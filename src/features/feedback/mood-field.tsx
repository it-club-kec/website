import { Yak } from '@/components/art/yak'
import { Help } from '@/components/field'
import { useField } from '@/components/form-context'
import { moods } from './feedback'

/** One mood of four. The arrow keys move between them. */
export function MoodField() {
  const { help, aria } = useField({ name: 'mood' })
  return (
    <fieldset role="radiogroup" aria-required className="min-w-0" {...aria}>
      <legend className="sr-only">How was it?</legend>
      <div className="grid grid-cols-2 gap-2 tablet:grid-cols-4">
        {moods.map(({ value, label, pose }) => (
          <label
            key={value}
            className="relative grid cursor-pointer content-between justify-items-center gap-2 border border-default bg-surface p-2 text-center transition-[background-color,border-color] duration-hover hover:border-strong has-checked:border-strong has-checked:bg-subtle has-checked:outline-1 has-checked:outline-(--kec-border-strong) has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus) forced-colors:has-checked:outline-3"
          >
            <input type="radio" name="mood" value={value} required className="peer sr-only" />
            <Yak pose={pose} className="w-24 max-w-full" />
            <span className="type-label-md">{label}</span>
          </label>
        ))}
      </div>
      <div className="mt-2 empty:hidden">
        <Help {...help} />
      </div>
    </fieldset>
  )
}
