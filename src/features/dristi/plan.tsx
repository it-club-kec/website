import { formatShortDay, nepalDay } from '@/lib/time'
import { arenaNames } from './arena'
import { PlanRow } from './plan-row'
import type { Festival } from './queries'

type Step = Festival['event']['schedule'][number]
type Timed = { startsAt: string; endsAt: string; schedule: Step[] }

/** Each step is on until the next one of the same event starts. */
const withEnds = ({ schedule, endsAt }: Timed) =>
  schedule.map((step, n) => ({ ...step, endsAt: schedule[n + 1]?.startsAt ?? endsAt }))

/** An event whose steps nobody wrote down still has a first and a last moment. */
const stepsOf = (event: Timed) =>
  event.schedule.length > 0
    ? withEnds(event)
    : withEnds({
        ...event,
        schedule: [
          { startsAt: event.startsAt, title: 'Starts', details: '', isBreak: false },
          { startsAt: event.endsAt, title: 'Ends', details: '', isBreak: false },
        ],
      })

/** The steps of all events, first by day and then by event. */
export function planOf({ event, arenas }: Pick<Festival, 'event' | 'arenas'>) {
  const steps = [
    ...withEnds(event).map((step) => ({ name: event.title, step })),
    ...arenas.flatMap((one) => stepsOf(one).map((step) => ({ name: arenaNames[one.arena], step }))),
  ]
  const days = Map.groupBy(steps, ({ step }) => nepalDay(Date.parse(step.startsAt)))
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, ofDay]) => ({ day, events: [...Map.groupBy(ofDay, ({ name }) => name)] }))
}

const words = ['', 'One day', 'Two days', 'Three days', 'Four days', 'Five days']

export function Plan({ days, madeAt }: { days: ReturnType<typeof planOf>; madeAt: number }) {
  if (days.length === 0) return null
  return (
    <section id="plan" className="scroll-mt-20 bg-subtle outline-none">
      <div className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
        <h2 className="type-heading-xl">{words[days.length] ?? 'The plan'}</h2>
        <div className="grid grid-cols-1 gap-6 desktop:grid-cols-3">
          {days.map(({ day, events }) => (
            <div key={day} className="grid grid-cols-1 content-start gap-6">
              {events.map(([name, steps]) => (
                <div key={name} className="grid grid-cols-1 gap-2">
                  <h3 className="type-heading-sm">
                    {formatShortDay(day)}, {name}
                  </h3>
                  <ol>
                    {steps.map(({ step }) => (
                      <PlanRow key={`${step.startsAt} ${step.title}`} step={step} madeAt={madeAt} />
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
