import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { flagHash } from '@/features/dristi/secrets'
import {
  addHint,
  changeChallenge,
  changeHint,
  removeHint,
  saveChallenge,
  setFlag,
} from '@/features/scores/challenge-actions'
import { challengeForStaff, challengesOf } from '@/features/scores/challenges'
import { tags } from '@/lib/cache'
import { makeArena } from '../support/arenas'
import { makeChallenge, removeTeams } from '../support/dristi'
import { logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { removeMine } from '../support/registrations'
import { logInAsAdmin, refusals } from '../support/scores'

const maintainer = await makePerson('maintainer')
beforeEach(async () => {
  await logInWithApp(maintainer)
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const form = (event: number, more = {}) => ({
  event,
  title: 'Made up riddle',
  slug: `riddle-${tag()}`,
  category: 'Web',
  points: '150',
  opens: '2030-01-12T10:00',
  closes: '2030-01-12T14:00',
  blocks: '[]',
  ...more,
})
const hashOf = (challenge: number) =>
  sql(`select encode(flag_hash, 'base64') from private.challenge_flags
    where challenge_id = ${challenge}`)
const hints = (challenge: number) =>
  sql(`select body, shown_at <= now() from public.challenge_hints
    where challenge_id = ${challenge} order by id`)

test('only a maintainer or an admin past the second step changes challenges', async () => {
  const { id } = makeArena('ctf')
  const challenge = makeChallenge(id)
  sql(`insert into public.challenge_hints (challenge_id, body, shown_at)
    values (${challenge.id}, 'Old hint', '2030-01-01T00:00:00Z')`)
  const [hint] = (await challengeForStaff(id, challenge.id))!.hints
  const was = { body: hint!.body, shownAt: hint!.shown_at }
  const work = async () => [
    await saveChallenge(form(id)),
    await setFlag({ challenge: challenge.id, flag: 'made{up}' }),
    await addHint({ challenge: challenge.id, body: 'New hint' }),
    await changeHint({ id: hint!.id, body: 'Other words', was }),
    await changeChallenge({ id: challenge.id, to: 'take-back' }),
  ]
  expect(await refusals(work)).toEqual([])
  expect(await refusals(async () => [await removeHint({ id: hint!.id, was })])).toEqual([])
  expect(hashOf(challenge.id)).toBe('')
  expect(hints(challenge.id)).toBe('Old hint|f')
  expect(sql(`select count(*) from public.challenges where event_id = ${id}`)).toBe('1')
  expect(updateTag).not.toHaveBeenCalled()
  await logInAsAdmin()
  expect((await work()).map(({ ok }) => ok)).toEqual([true, true, true, true, true])
  expect(updateTag).toHaveBeenCalledWith(tags.dristi())
})

test('a new challenge is a draft, then it is published, taken back, deleted and brought back', async () => {
  const { id } = makeArena('ctf')
  const made = await saveChallenge(form(id, { category: 'Reverse Engineering' }))
  if (!made.ok) throw new Error(made.message)
  const challenge = made.data.id
  expect(made.data.current).toMatchObject({ category: 'Reverse engineering', points: '150' })
  const state = () =>
    sql(`select state, deleted_at is null from public.challenges where id = ${challenge}`)
  expect(state()).toBe('draft|t')
  for (const [to, wanted] of [
    ['publish', 'published|t'],
    ['take-back', 'draft|t'],
    ['publish', 'published|t'],
    ['delete', 'draft|f'],
  ] as const) {
    expect(await changeChallenge({ id: challenge, to })).toMatchObject({ ok: true })
    expect(state()).toBe(wanted)
  }
  expect(await changeChallenge({ id: challenge, to: 'publish' })).toMatchObject({
    problem: 'refused',
  })
  expect(await setFlag({ challenge, flag: 'made{up}' })).toMatchObject({ problem: 'refused' })
  expect(await addHint({ challenge, body: 'A hint' })).toMatchObject({ problem: 'refused' })
  expect(
    await saveChallenge({ ...form(id), id: challenge, version: made.data.version }),
  ).toMatchObject({ problem: 'refused' })
  expect((await challengesOf(id)).trash).toMatchObject([{ id: challenge }])
  expect(await changeChallenge({ id: challenge, to: 'bring-back' })).toMatchObject({ ok: true })
  expect(state()).toBe('draft|t')
})

test('two people who save at once do not overwrite each other', async () => {
  const { id } = makeArena('ctf')
  const made = await saveChallenge(form(id))
  if (!made.ok) throw new Error(made.message)
  const { id: challenge, version, current } = made.data
  const mine = { ...current, event: id, id: challenge, version }
  const [one, two] = await Promise.all([
    saveChallenge({ ...mine, points: '200' }),
    saveChallenge({ ...mine, title: 'Other title' }),
  ])
  expect([one, two].map((answer) => answer.ok && answer.data.saved).sort()).toEqual([false, true])
  const [lost, won] = one.ok && one.data.saved ? [two, one] : [one, two]
  expect(lost.ok && lost.data.current).toEqual(won.ok && won.data.current)
  expect(lost.ok && lost.data.version).toBe(version + 1)
})

test('refuses a link that is taken, another event, and an event that is no CTF', async () => {
  const { id } = makeArena('ctf')
  const typed = form(id)
  expect(await saveChallenge(typed)).toMatchObject({ ok: true })
  expect(await saveChallenge(typed)).toMatchObject({
    fields: { slug: expect.stringContaining('has this link') },
  })
  expect(await saveChallenge(form(makeArena('games').id))).toMatchObject({ problem: 'refused' })
  const other = makeChallenge(makeArena('ctf').id)
  expect(await saveChallenge({ ...form(id), id: other.id, version: 1 })).toMatchObject({
    problem: 'refused',
  })
  expect(await challengeForStaff(id, other.id)).toBeNull()
})

test('a flag is saved only as a hash and nothing gives it back', async () => {
  const { id } = makeArena('ctf')
  const challenge = makeChallenge(id)
  const flag = `made{${tag()}}`
  const said = vi.spyOn(console, 'error').mockImplementation(() => {})
  const answer = await setFlag({ challenge: challenge.id, flag: ` ${flag} ` })
  expect(answer).toEqual({ ok: true, data: undefined })
  expect(Buffer.from(hashOf(challenge.id), 'base64').toString('base64url')).toBe(
    flagHash(challenge.id, flag),
  )
  const seen = [
    await challengeForStaff(id, challenge.id),
    await challengesOf(id),
    said.mock.calls,
    sql(`select coalesce(string_agg(a::text, ' '), '') from private.activity a
      where details ->> 'challenge' = '${challenge.id}'`),
  ]
  expect(JSON.stringify(seen)).toContain('challenge_flag_set')
  expect(JSON.stringify(seen)).not.toContain(flag)
  expect(JSON.stringify(seen)).not.toContain(flagHash(challenge.id, flag))
  expect((await challengeForStaff(id, challenge.id))?.hasFlag).toBe(true)
  said.mockRestore()

  await setFlag({ challenge: challenge.id, flag: 'another' })
  expect(Buffer.from(hashOf(challenge.id), 'base64').toString('base64url')).toBe(
    flagHash(challenge.id, 'another'),
  )
})

test('hints: now or later, never twice, and not over the words of somebody else', async () => {
  const { id } = makeArena('ctf')
  const { id: challenge } = makeChallenge(id)
  const later = { challenge, body: 'Look at the source', shown: '2030-01-12T11:00' }
  await addHint(later)
  await addHint(later)
  await addHint({ challenge, body: 'Now' })
  await addHint({ challenge, body: 'Now' })
  expect(hints(challenge)).toBe('Look at the source|f\nNow|t')
  // The same words at another time are not the same form.
  for (const shown of ['2030-01-12T12:00', undefined]) {
    expect(await addHint({ ...later, shown })).toMatchObject({
      fields: { body: expect.stringContaining('already') },
    })
  }
  expect(hints(challenge)).toBe('Look at the source|f\nNow|t')

  const first = (await challengeForStaff(id, challenge))!.hints.find(
    ({ body }) => body === later.body,
  )!
  const was = { body: first.body, shownAt: first.shown_at }
  expect(await changeHint({ id: first.id, body: 'Mine', was })).toMatchObject({ ok: true })
  expect(await changeHint({ id: first.id, body: 'Theirs', was })).toMatchObject({
    problem: 'changed',
  })
  expect(await removeHint({ id: first.id, was })).toMatchObject({ problem: 'changed' })
  expect(hints(challenge)).toBe('Mine|t\nNow|t')
  const mine = (await challengeForStaff(id, challenge))!.hints.find(({ body }) => body === 'Mine')!
  const gone = { id: mine.id, was: { body: mine.body, shownAt: mine.shown_at } }
  expect(await removeHint(gone)).toMatchObject({ ok: true })
  expect(await removeHint(gone)).toMatchObject({ ok: true })
  expect(hints(challenge)).toBe('Now|t')
})
