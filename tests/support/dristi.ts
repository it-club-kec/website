import { randomBytes } from 'node:crypto'
import { makeEvent, mine } from './registrations'
import { sql, tag } from './sql'

/** An event with teams. Open for registration until its start in five days, when nothing else is said. */
export const makeTeamEvent = (
  kind: 'hackathon' | 'ctf' | 'games' = 'ctf',
  { seats = null, set = {} }: { seats?: number | null; set?: Record<string, string> } = {},
) => makeEvent({ seats, set: { kind: `'${kind}'`, ...set } })

export function makeChallenge(
  event: number,
  { points = 100, opens = '-1 hour', closes = '1 hour' } = {},
) {
  const slug = `puzzle-${tag()}`
  const id = sql(`insert into public.challenges
      (event_id, slug, title, category, points, opens_at, closes_at, state)
    values (${event}, '${slug}', 'Made up puzzle', 'web', ${points},
      now() + interval '${opens}', now() + interval '${closes}', 'published') returning id`)
  return { id: Number(id), slug }
}

const bytes = (hash: string) => `'\\x${Buffer.from(hash, 'base64url').toString('hex')}'`

export function setFlag(challenge: number, hash: string) {
  sql(`insert into private.challenge_flags values (${challenge}, ${bytes(hash)})
    on conflict (challenge_id) do update set flag_hash = excluded.flag_hash`)
}

/** A team that is already in, also in an event that has started. */
export function makeTeam(event: number, codeHash: string, name = `Team ${tag()}`) {
  const id = Number(
    sql(`insert into public.teams (event_id, name) values (${event}, '${name}') returning id`),
  )
  sql(`insert into private.team_codes values (${id}, ${bytes(codeHash)})`)
  return { id, name }
}

export function makeRepository(event: number) {
  const { id } = makeTeam(event, randomBytes(32).toString('base64url'))
  const name = `${mine}/${tag()}`
  sql(`insert into public.repositories (team_id, full_name) values (${id}, '${name}')`)
  return { team: id, name, number: 1e12 + Math.floor(Math.random() * 1e12) }
}

export const points = (team: number) =>
  Number(sql(`select points from public.scoreboard where team_id = ${team}`))

/**
 * SQL that deletes these teams and challenges with everything below them. Both are SQL that gives ids.
 * The ledger refuses every change, so the test database looks away for a moment. It then follows no
 * foreign key either, so every table has to be named here.
 */
export const teamRemoval = (teams: string, challenges: string) => `
  set local session_replication_role = replica;
  delete from public.commits where repository_id in
    (select id from public.repositories where team_id in (${teams}));
  delete from public.repositories where team_id in (${teams});
  delete from public.score_entries where team_id in (${teams});
  delete from public.solves where team_id in (${teams}) or challenge_id in (${challenges});
  delete from private.flag_attempts where team_id in (${teams}) or challenge_id in (${challenges});
  delete from private.challenge_flags where challenge_id in (${challenges});
  delete from public.challenge_hints where challenge_id in (${challenges});
  delete from public.challenges where id in (${challenges});
  delete from private.team_codes where team_id in (${teams});
  delete from public.team_members where team_id in (${teams});
  delete from public.teams where id in (${teams});
  set local session_replication_role = origin;`

export function removeTeams() {
  const events = `select id from public.events where slug like '${mine}-%'`
  sql(`begin;
    create temp table my_teams on commit drop as
      select id from public.teams where event_id in (${events});
    create temp table my_challenges on commit drop as
      select id from public.challenges where event_id in (${events});
    ${teamRemoval('select id from my_teams', 'select id from my_challenges')}
    delete from public.matches where event_id in (${events});
    delete from public.festival_events where event_id in (${events});
    delete from private.webhook_events where delivery_id like '${mine}%';
    commit`)
}

/** Teams and puzzles that a browser test put into the made-up festival, which everyone shares. */
export function removeFromFestival(teamNames: string[], challenges: number[]) {
  const names = teamNames.map((name) => `'${name}'`).join() || 'null'
  sql(`begin;
    create temp table my_teams on commit drop as select id from public.teams where name in (${names});
    ${teamRemoval('select id from my_teams', challenges.join() || 'null')}
    commit`)
}

export const festivalEvent = (slug: string) =>
  Number(sql(`select id from public.events where slug = '${slug}'`))
