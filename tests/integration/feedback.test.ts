import { browser, newAddress } from '../support/request'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { saveDetails } from '@/features/events/actions'
import { eventForStaff } from '@/features/events/staff'
import { feedbackOfLink, sendFeedback } from '@/features/feedback/actions'
import { askPeople, downloadFeedback, saveQuestions } from '@/features/feedback/staff-actions'
import { resultsOf } from '@/features/feedback/staff'
import { handlers } from '@/lib/jobs/handlers'
import { loggedMail } from '@/lib/email/provider'
import { dailyEmails } from '@/lib/email/send'
import { linkValues } from '@/lib/link-values'
import { feedbackLink, linkCode } from '@/lib/links'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { giveBackQuota, makeEvent, makePlace, removeMine } from '../support/registrations'

vi.hoisted(() => (process.env.EMAIL_PROVIDER = 'log'))
const printed: string[] = []
beforeAll(() => {
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...words) => void printed.push(words.join(' ')))
  }
})
beforeEach(() => void (browser.address = newAddress()))
afterAll(() => {
  removeMine()
  removePeople()
})

const over = { starts_at: `now() - interval '3 hours'`, ends_at: `now() - interval '1 hour'` }
function makeVisit(count: number) {
  const event = makeEvent({ set: over })
  const people = Array.from({ length: count }, () => makePlace(event.id))
  for (const { id } of people) {
    sql(`insert into public.check_ins (registration_id, scan_id, scanned_at)
      values (${id}, '${randomUUID()}', now())`)
  }
  return { ...event, people }
}
type Link = Parameters<typeof feedbackOfLink>[0]
const linkOf = (id: string) => {
  const link = new URL(feedbackLink({ id, version: 1 }))
  expect(link.pathname + link.search).toBe('/feedback')
  return linkValues(link.hash) as Link
}
type Given = Parameters<typeof sendFeedback>[0]
const answer = (id: string, more: Partial<Given> = {}) =>
  sendFeedback({ link: linkOf(id), mood: '4', liked: 'The lab', better: '', ...more })

test('only the link of somebody who came opens the questions', async () => {
  const { id, people } = makeVisit(1)
  const person = people[0]!.publicId
  expect(await feedbackOfLink(linkOf(person))).toMatchObject({
    ok: true,
    data: { title: 'Made up event', questions: { liked: 'What did you like?' } },
  })
  const absent = makePlace(id).publicId
  const wrong = { ...linkOf(person), code: linkCode('cancel-seat', { id: person, version: 1 }) }
  expect(await feedbackOfLink(linkOf(absent))).toMatchObject({ ok: false, problem: 'refused' })
  expect(await feedbackOfLink(wrong)).toMatchObject({ ok: false, problem: 'refused' })
  expect(await answer(person, { link: wrong })).toMatchObject({ ok: false, problem: 'refused' })
  expect(await answer(absent)).toMatchObject({ ok: false, problem: 'refused' })
  expect(sql(`select count(*) from public.feedback where event_id = ${id}`)).toBe('0')
})

test('five answers show together, one for each person, and nothing we keep names one', async () => {
  const { id, slug, people } = makeVisit(6)
  await logInWithApp(await makePerson('maintainer'))
  for (const { publicId } of people.slice(0, 4)) {
    expect(await answer(publicId)).toMatchObject({ ok: true, data: { isNew: true } })
  }
  expect(await answer(people[0]!.publicId, { mood: '1' })).toMatchObject({ data: { isNew: false } })
  expect(await resultsOf(id)).toMatchObject({ came: 6, answered: 4, shown: 0, liked: [] })
  await answer(people[4]!.publicId, { mood: '1', better: '=1+1' })
  expect(await resultsOf(id)).toMatchObject({ answered: 5, shown: 5, moods: { 4: 4, 1: 1 } })

  const file = await downloadFeedback({ event: id })
  if (!file.ok) throw new Error(file.message)
  expect(file.data.name).toContain(slug)
  expect(file.data.text).toContain('Loved it')
  expect(file.data.text).not.toMatch(/(^|[,"])=1\+1/m)

  const kept = sql(`select jsonb_agg(t) from private.feedback_tickets t where event_id = ${id}`)
  for (const { publicId, email } of people) {
    expect(kept).not.toContain(publicId)
    expect(printed.join('\n')).not.toContain(publicId)
    expect(printed.join('\n')).not.toContain(email)
  }
})

test('the questions stay after the first answer, and a writer reads and asks nothing', async () => {
  const { id, people } = makeVisit(5)
  await logInWithApp(await makePerson('maintainer'))
  const words = { event: id, liked: 'What was fun?', better: 'What next?' }
  expect(await saveQuestions(words)).toMatchObject({ ok: true })
  expect(await feedbackOfLink(linkOf(people[0]!.publicId))).toMatchObject({
    data: { questions: { liked: 'What was fun?' } },
  })
  await answer(people[0]!.publicId)
  expect(await saveQuestions(words)).toMatchObject({ ok: false, problem: 'refused' })
  // The form keeps the end in minutes, the made-up event has seconds: that alone is another end.
  const { version, details } = (await eventForStaff(id))!
  const moved = await saveDetails({ ...details, id, version, wasPublished: true, publish: true })
  expect(moved).toMatchObject({
    problem: 'invalid',
    fields: { ends: expect.stringContaining('already told us') as string },
  })
  await logIn(await makePerson('writer'))
  expect((await saveQuestions(words)).ok).toBe(false)
  expect((await askPeople({ event: id })).ok).toBe(false)
  expect((await downloadFeedback({ event: id })).ok).toBe(false)
  await expect(resultsOf(id)).rejects.toThrow('not_allowed')
})

describe('the email', () => {
  test('the email goes once to each person who came, with a link that works', async () => {
    const normal = { ...dailyEmails }
    // Everybody on this database shares the count of the day, and it can be full.
    Object.assign(dailyEmails, { all: 100_000, bulk: 100_000 })
    try {
      const { id, slug, people } = makeVisit(5)
      makePlace(id)
      await logInWithApp(await makePerson('maintainer'))
      expect(await askPeople({ event: id })).toMatchObject({ data: { people: 5 } })
      expect(await askPeople({ event: id })).toMatchObject({ data: { people: 0 } })
      expect(await resultsOf(id)).toMatchObject({ asked: true })

      const { id: registration, publicId, email } = people[0]!
      const send = () => handlers['email.how_was_it']!({ registration }, false)
      sql(`update public.events set state = 'draft' where id = ${id}`)
      expect(await send()).toMatchObject({ result: 'later' })
      sql(`update public.events set state = 'published' where id = ${id};
      insert into public.albums (slug, title, held_on, event_id, state, agreed)
      values ('${slug}', 'Made up event', current_date, ${id}, 'published', true)`)
      loggedMail.length = 0
      // Only a photo that shows is worth a link. The first job wrote the email, so each look asks another person.
      const linkFor = async (person: (typeof people)[number]) => {
        expect(await handlers['email.how_was_it']!({ registration: person.id }, false)).toEqual({
          result: 'done',
        })
        giveBackQuota(1, 1)
        const mail = JSON.stringify(loggedMail.find(({ to }) => String(to) === person.email))
        return mail.includes(`/gallery/${slug}`)
      }
      expect(await linkFor(people[1]!)).toBe(false)
      const photo = sql(`with file as (insert into public.media (owner, bucket, path, state, alt)
        select user_id, 'gallery', '${slug}.webp', 'ready', '' from public.staff_accounts limit 1 returning id)
      insert into public.photos (album_id, media_id, waits)
        select a.id, file.id, true from public.albums a, file where a.event_id = ${id} returning media_id`)
      expect(await linkFor(people[2]!)).toBe(false)
      sql(`update public.photos set waits = false where media_id = ${photo}`)
      expect(await send()).toEqual({ result: 'done' })
      const mail = JSON.stringify(loggedMail.find(({ to }) => String(to) === email))
      expect(mail).toContain(linkCode('feedback', { id: publicId, version: 1 }))
      expect(mail).toContain(`/gallery/${slug}`)
      giveBackQuota(1, 1)

      sql(`delete from public.media where id = ${photo};
      delete from private.jobs where idempotency_key = 'files.delete/media/${photo}';
      delete from public.albums where event_id = ${id}; update public.events
      set ends_at = now() - interval '31 days', starts_at = now() - interval '32 days' where id = ${id}`)
      expect(await send()).toMatchObject({ result: 'done', note: expect.any(String) as string })
      expect(await answer(publicId)).toMatchObject({ ok: false, problem: 'refused' })
    } finally {
      Object.assign(dailyEmails, normal)
    }
  })
})
