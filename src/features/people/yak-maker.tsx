import { YakPortrait } from '@/components/art/yak-portrait'
import {
  clothesColors,
  clothesKinds,
  extras,
  faces,
  glassesKinds,
  hairColors,
  hairs,
  type YakStyle,
} from '@/components/art/yak-style'
import { Checkbox } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { SegmentedControl } from '@/components/segmented-control'

type Props = { yak: YakStyle; onChange: (yak: YakStyle) => void }

/** Each picture is this person's yak with only that one part changed. */
function Pick<K extends keyof YakStyle>({
  label,
  name,
  options,
  yak,
  onChange,
}: Props & {
  label: string
  name: K
  options: readonly { value: YakStyle[K] & string; label: string }[]
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 type-label-md">{label}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(5.5rem,100%),1fr))] gap-3">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative grid cursor-pointer grid-cols-1 content-start gap-1 border border-default p-2 text-center type-label-md wrap-anywhere transition-[background-color,border-color] duration-hover hover:border-strong has-checked:border-strong has-checked:bg-subtle has-checked:shadow-[inset_0_0_0_1px_var(--kec-border-strong)] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus)"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === yak[name]}
              onChange={() => onChange({ ...yak, [name]: option.value })}
              className="sr-only"
            />
            <YakPortrait yak={{ ...yak, [name]: option.value }} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Color<K extends 'hairColor' | 'clothesColor'>({
  label,
  name,
  options,
  yak,
  onChange,
}: Props & { label: string; name: K; options: readonly { value: YakStyle[K]; label: string }[] }) {
  return (
    <div className="grid grid-cols-1 justify-items-start gap-2">
      <span aria-hidden="true" className="type-label-md">
        {label}
      </span>
      <SegmentedControl
        label={label}
        name={name}
        options={options}
        value={yak[name]}
        onChange={(value) => onChange({ ...yak, [name]: value })}
      />
    </div>
  )
}

export function YakMaker(props: Props) {
  const { yak, onChange } = props
  return (
    <Box title="Mascot">
      <Pick label="Hair" name="hair" options={hairs} {...props} />
      <Color label="Color of the hair" name="hairColor" options={hairColors} {...props} />
      <Pick label="Face" name="face" options={faces} {...props} />
      <Checkbox
        label="Eyelashes"
        name="lashes"
        checked={yak.lashes}
        onChange={(event) => onChange({ ...yak, lashes: event.target.checked })}
      />
      <Pick label="Clothes" name="clothes" options={clothesKinds} {...props} />
      <Color label="Color of the clothes" name="clothesColor" options={clothesColors} {...props} />
      <Pick label="Glasses" name="glasses" options={glassesKinds} {...props} />
      <Pick label="On the head" name="extra" options={extras} {...props} />
    </Box>
  )
}
