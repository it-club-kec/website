'use server'

import { randomUUID } from 'node:crypto'
import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { printSample } from '@/lib/certificates/print'
import { sampleId, type Signer } from '@/lib/certificates/draw'
import { designs } from '@/lib/certificates/designs'
import { must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import { sendEmail } from '@/lib/email/send'
import { certificateReady } from '@/lib/email/templates'
import { siteLink } from '@/lib/links'
import { formatDay } from '@/lib/time'
import { isDraft } from './group'
import { cannotPrint, certificateOf, missingLetters, pictureOf, prefixOf, standIn } from './paper'
import {
  findCertificates,
  groupById,
  groupsOf,
  groupYears,
  peopleOfGroup,
  signers,
  testAddresses,
} from './queries'
import {
  findSchema,
  acceptSchema,
  addNamesSchema,
  checkedInSchema,
  addressSchema,
  correctSchema,
  designSchema,
  detailsSchema,
  groupSchema,
  oneSchema,
  pictureSchema,
  testSchema,
} from './schema'
import { inWords } from './database-words'
import { testWentOut } from '@/lib/db/certificates'
import { fillWords, usualMessage, usualSubject } from '@/lib/certificates/words'

async function openGroup(id: number) {
  const group = await groupById(id)
  if (!group) throw new ActionProblem('refused', 'This group is not there any more.')
  if (!isDraft(group)) {
    throw new ActionProblem(
      'refused',
      'These certificates are made already. Start a new group for a change.',
    )
  }
  return group
}

async function chosenSigners(ids: number[]): Promise<Signer[]> {
  if (!ids.length) return []
  const all = await signers()
  return ids.flatMap((id) => all.find((one) => one.id === id) ?? [])
}

async function mustPrint(fields: Record<string, string>) {
  for (const [field, text] of Object.entries(fields)) {
    const missing = await missingLetters(text)
    if (missing.length) {
      throw new ActionProblem('invalid', undefined, { [field]: cannotPrint(missing) })
    }
  }
}

/** The paper as it looks with what is typed right now. */
export const showPaper = staffAction({
  name: 'certificates.picture',
  right: 'certificates',
  input: pictureSchema,
  limit: { max: 120, seconds: 60 },
  run: async ({ values: { signatures, date = '2027-01-01', ...paper } }) => {
    const chosen = await chosenSigners(signatures.map(Number))
    return pictureOf(certificateOf({ ...paper, date }, chosen))
  },
})

const titleOfEvent = async (db: SessionDb, id: number) => {
  const event = must(
    await db.from('events').select('title').eq('id', id).is('deleted_at', null).maybeSingle(),
  )
  if (!event) throw new ActionProblem('invalid', undefined, { event: 'Choose another event.' })
  return event.title
}

/** Makes a group, or changes one that is not approved yet. */
export const saveGroup = staffAction({
  name: 'certificates.save',
  right: 'certificates',
  input: detailsSchema,
  run: async ({ values, db }) => {
    const { id, version, kind, event, label, date, design, length, sentence } = values
    const before = id ? await openGroup(id) : null
    const eventId = kind === 'event' ? Number(event) : null
    const isSame = before?.kind === kind && before.eventId === eventId
    // The group keeps its own copy of the title, also when the event gets another one.
    const title = !eventId ? values.title : isSame ? before.title : await titleOfEvent(db, eventId)
    await mustPrint({ [eventId ? 'event' : 'title']: title, length, sentence })
    const row = {
      template: design,
      event_title: title,
      event_date: date,
      starts_on: kind === 'contribution' ? (values.from ?? null) : null,
      project_url: kind === 'contribution' ? values.projectUrl || null : null,
      label,
      length,
      sentence,
      signature_ids: values.signatures.map(Number),
    }
    if (before && isSame) {
      const saved = await inWords(() =>
        db
          .from('certificate_batches')
          .update(row)
          .eq('id', before.id)
          .eq('version', version ?? 0)
          .select('id')
          .maybeSingle(),
      )
      if (!saved) throw new ActionProblem('changed')
      refresh()
      return { id: saved.id }
    }
    if (before && (await peopleOfGroup(before.id)).length) {
      throw new ActionProblem('invalid', undefined, {
        kind: 'There are names in this group. Start a new one for something else.',
      })
    }
    const made = await inWords(() =>
      db
        .from('certificate_batches')
        .insert({
          ...row,
          kind,
          event_id: eventId,
          id_prefix: prefixOf(design, date),
          subject: usualSubject(title),
          message: usualMessage,
        })
        .select('id')
        .single(),
    )
    if (before) await inWords(() => db.rpc('certificate_group_remove', { p_batch: before.id }))
    return { id: made.id }
  },
})

export const changeDesign = staffAction({
  name: 'certificates.design',
  right: 'certificates',
  input: designSchema,
  run: async ({ values: { id, design }, db }) => {
    await openGroup(id)
    await inWords(() =>
      db
        .from('certificate_batches')
        .update({ template: design })
        .eq('id', id)
        .select('id')
        .single(),
    )
    return { id }
  },
})

export const removeGroup = staffAction({
  name: 'certificates.remove_group',
  right: 'certificates',
  input: groupSchema,
  run: async ({ values: { group }, db }) => {
    await inWords(() => db.rpc('certificate_group_remove', { p_batch: group }))
  },
})

/** Groups by their title, and certificates by name, email or ID. */
export const findAll = staffAction({
  name: 'certificates.find',
  right: 'certificates',
  input: findSchema,
  run: async ({ values: { words } }) => {
    const parts = words.toLowerCase().split(/\s+/)
    const [found, ...lists] = await Promise.all([
      findCertificates(words),
      ...(await groupYears()).map((year) => groupsOf({ year })),
    ])
    const groups = lists.flat().filter(({ title, label }) => {
      const text = `${title} ${label}`.toLowerCase()
      return parts.every((part) => text.includes(part))
    })
    return { words, groups, found }
  },
})

export const addNames = staffAction({
  name: 'certificates.add',
  right: 'certificates',
  input: addNamesSchema,
  run: async ({ values: { group, requestId, people }, db }) => {
    await openGroup(group)
    const missing = await missingLetters(people.map(({ name }) => name).join(' '))
    if (missing.length) {
      const who = people.find(({ name }) => missing.some((letter) => name.includes(letter)))
      throw new ActionProblem('refused', `${who?.name ?? 'One name'}: ${cannotPrint(missing)}`)
    }
    const added = await inWords(() =>
      db.rpc('certificates_add', { p_batch: group, p_people: people, p_request: requestId }),
    )
    refresh()
    return { added }
  },
})

export const addCheckedIn = staffAction({
  name: 'certificates.add_checked_in',
  right: 'certificates',
  input: checkedInSchema,
  run: async ({ values: { group, all }, db }) => {
    const { eventId } = await openGroup(group)
    if (!eventId) throw new ActionProblem('refused', 'This group does not belong to an event.')
    const added = await inWords(() =>
      db.rpc('certificates_add_attendees', { p_batch: group, p_all: all }),
    )
    refresh()
    return { added }
  },
})

/** Only before the certificates are made. Later the paper stays as it is. */
export const correctPerson = staffAction({
  name: 'certificates.correct',
  right: 'certificates',
  input: correctSchema,
  run: async ({ values: { group, id, name, email }, db }) => {
    await openGroup(group)
    await mustPrint({ name })
    const row = await inWords(
      () =>
        db
          .from('certificates')
          .update({ person_name: name, email: email || null })
          .eq('id', id)
          .eq('batch_id', group)
          .eq('state', 'draft')
          .select('id')
          .maybeSingle(),
      { email: 'This person is in the group already.' },
    )
    if (!row) throw new ActionProblem('refused', 'This certificate cannot change any more.')
    refresh()
  },
})

export const leaveOut = staffAction({
  name: 'certificates.leave_out',
  right: 'certificates',
  input: oneSchema,
  run: async ({ values: { id }, db }) => {
    must(await db.rpc('certificate_remove', { p_id: id }))
    refresh()
  },
})

/** Saves the words, then sends them with a sample. Only a test that went out opens the next step. */
export const sendTest = staffAction({
  name: 'certificates.test',
  right: 'certificates',
  input: testSchema,
  limit: { max: 10, seconds: 10 * 60 },
  run: async ({ values: { group: id, version, subject, message, to }, staff, db }) => {
    await openGroup(id)
    const saved = await inWords(() =>
      db
        .from('certificate_batches')
        .update({ subject, message })
        .eq('id', id)
        .eq('version', version)
        .select('version')
        .maybeSingle(),
    )
    if (!saved) throw new ActionProblem('changed')
    const group = await openGroup(id)
    const [first] = (await peopleOfGroup(id)).filter(({ status }) => status === 'draft')
    if (!first) throw new ActionProblem('refused', 'Add at least one person first.')

    const known = await testAddresses()
    const fresh = to.filter((address) => !known.includes(address))
    if (fresh.length) {
      must(
        await db.from('certificate_test_addresses').upsert(
          fresh.map((email) => ({ email })),
          { ignoreDuplicates: true },
        ),
      )
    }

    const person = { name: first.name || standIn, number: sampleId(group.prefix) }
    const pdf = await printSample(
      certificateOf(group, await chosenSigners(group.signatures), person),
    )
    const content = certificateReady({
      name: person.name,
      kind: designs[group.design].heading,
      event: `${group.title}, ${formatDay(`${group.date}T12:00:00Z`)}`,
      number: person.number,
      link: siteLink('/certificates'),
      subject: `Test: ${fillWords(subject, person)}`,
      message: fillWords(message, person),
    })
    const run = randomUUID()
    const failed: string[] = []
    let isFull = false
    for (const [at, address] of to.entries()) {
      const { result, note } = await sendEmail({
        key: `certificate_test/${run}/${at + 1}`,
        kind: 'certificate_test',
        to: address,
        content,
        group: 'bulk',
        lastTry: true,
        attachments: [{ name: 'sample-certificate.pdf', type: 'application/pdf', content: pdf }],
      })
      if (result !== 'done' || note) failed.push(address)
      isFull ||= result === 'quota'
    }
    refresh()
    if (failed.length === to.length) {
      throw new ActionProblem(
        'refused',
        isFull
          ? 'The emails of today are used up. Send the test tomorrow.'
          : 'The test could not be sent now. Try again later.',
      )
    }
    if (!(await testWentOut(staff.userId, id, group.version))) throw new ActionProblem('changed')
    return { sent: to.length - failed.length, failed, version: group.version }
  },
})

export const acceptTest = staffAction({
  name: 'certificates.accept',
  right: 'certificates',
  input: acceptSchema,
  run: async ({ values: { group, version }, db }) => {
    const accepted = must(
      await db.rpc('certificates_test_accept', { p_batch: group, p_version: version }),
    )
    if (!accepted) throw new ActionProblem('refused', 'Send a test of this version first.')
    refresh()
  },
})

export const forgetTestAddress = staffAction({
  name: 'certificates.forget_address',
  right: 'certificates',
  input: addressSchema,
  run: async ({ values: { email }, db }) => {
    must(await db.from('certificate_test_addresses').delete().eq('email', email))
    refresh()
  },
})
