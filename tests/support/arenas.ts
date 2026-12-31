import { makeTeamEvent } from './dristi'
import { makeEvent } from './registrations'
import { sql } from './sql'

const draft = { state: `'draft'` }

/** A draft, so it never becomes the festival that everyone sees on /dristi. */
export const makeFestival = () =>
  makeEvent({ set: { kind: `'festival'`, title: `'Made up festival'`, ...draft } }).id

export function makeArena(
  arena: 'hackathon' | 'ctf' | 'games',
  { teamSize = 4, set = {} }: { teamSize?: number; set?: Record<string, string> } = {},
) {
  const festival = makeFestival()
  const { id, slug } = makeTeamEvent(arena, { set: { ...draft, ...set } })
  sql(`insert into public.festival_events (event_id, festival_id, arena, team_size)
    values (${id}, ${festival}, '${arena}', ${teamSize})`)
  return { id, slug, festival }
}
