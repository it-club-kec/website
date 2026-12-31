import { registrationState, signUpCloses } from '@/features/events/event'
import { arenaNames, type ArenaEvent } from './arena'
import { canRegister } from './registration'
import { festivalStage } from './stage'
import { list } from './words'

export const dristiNamed = (edition: string) => `Dristi ${edition}`.trim()

/** Until somebody sets the edition, "Dristi 5.0" as the title of the festival is enough. */
export const editionOf = ({
  title,
  settings,
}: {
  title: string
  settings: { edition: string } | null
}) => settings?.edition ?? /^\s*Dristi\s+(\d+(\.\d+)?)\s*$/i.exec(title)?.[1] ?? ''

/** How many there were: "4.0" is the fourth, and one that did not start yet does not count. */
export const editionsHeld = (known: { edition: string; hasStarted: boolean }[]) =>
  Math.max(
    0,
    ...known.map(({ edition, hasStarted }) => {
      const number = Number.parseInt(edition, 10) || 0
      return hasStarted ? number : number - 1
    }),
  )

export type CountSettings = {
  isOn: boolean
  /** Null for the next moment by itself. `words` belong to a chosen time only. */
  to: string | null
  words: string
  after: string
}

/** From a row of `festival_settings`. */
export const toCountdown = (row: {
  countdown_on: boolean
  countdown_to: string | null
  countdown_words: string
  after_words: string
}): CountSettings => ({
  ...{ isOn: row.countdown_on, to: row.countdown_to },
  ...{ words: row.countdown_words, after: row.after_words },
})

/** For a festival that nobody has set anything for. The same as in the database. */
export const standard: CountSettings = { isOn: true, to: null, words: '', after: 'Dristi is on' }

type Part = Pick<ArenaEvent, 'arena' | 'startsAt' | 'endsAt' | 'registration'>
type Days = { startsAt: string; endsAt: string; arenas: Part[] }

/** The next time when somebody can start or stop to register for this event. */
function nextOf(event: Part, now: number) {
  const state = registrationState(event, now)
  const { opensAt } = event.registration
  if (state === 'opens-later' && opensAt) return [{ event, verb: 'opens', to: Date.parse(opensAt) }]
  return canRegister(state) ? [{ event, verb: 'closes', to: signUpCloses(event) }] : []
}

/** What the page counts to at this moment, or the words after it. Null when there is nothing to say. */
export function countOf(
  { isOn, to, words, after }: CountSettings,
  festival: Days,
  now: number,
): { to: number; words: string } | { after: string } | null {
  const stage = festivalStage(festival, now)
  if (!isOn || stage.is === 'over') return null
  if (to) return now < Date.parse(to) ? { to: Date.parse(to), words } : { after }
  if (stage.is === 'on') return { after }

  const all = festival.arenas.flatMap((event) => nextOf(event, now))
  const next = all.filter((moment) => moment.to < stage.startsAt)
  const first = Math.min(...next.map((moment) => moment.to))
  const verb = next.find((moment) => moment.to === first)?.verb
  const together = next.filter((moment) => moment.to === first && moment.verb === verb)
  if (!verb) return { to: stage.startsAt, words: 'Dristi starts in' }
  const names = list(together.map(({ event }) => arenaNames[event.arena]))
  const isAll = all.every((moment) => together.includes(moment))
  return {
    to: first,
    words: isAll ? `Registration ${verb} in` : `${names} registration ${verb} in`,
  }
}
