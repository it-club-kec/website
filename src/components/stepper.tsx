import { cx } from '@/lib/cx'
import { Icon } from './icon'

const looks = {
  done: 'min-w-10 border-strong pt-3',
  current:
    'grow basis-20 border-strong bg-brand p-3 text-on-brand forced-colors:forced-color-adjust-none forced-colors:bg-[SelectedItem]! forced-colors:text-[SelectedItemText]!',
  next: 'min-w-10 border-default pt-3 text-subtle',
}

/** `current` counts from 1. Phones show the name of the current step only. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap items-start gap-2 type-label-lg tablet:flex-nowrap">
      {steps.map((name, index) => {
        const number = index + 1
        const state = number < current ? 'done' : number === current ? 'current' : 'next'
        return (
          <li
            key={name}
            aria-current={state === 'current' ? 'step' : undefined}
            className={cx('flex gap-2 border-t-[3px] tablet:flex-1 tablet:basis-0', looks[state])}
          >
            {state === 'done' ? (
              <>
                <Icon name="check" />
                <span className="sr-only">Done: </span>
              </>
            ) : (
              <span className="tabular-nums">{number}</span>
            )}
            <span className={cx(state !== 'current' && 'sr-only tablet:not-sr-only')}>{name}</span>
          </li>
        )
      })}
    </ol>
  )
}
