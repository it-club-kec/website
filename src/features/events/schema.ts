import { z } from 'zod'
import { coverKey, pictureId } from '@/features/media/schema'
import { blocksField } from '@/lib/blocks'
import { fromNepalInput } from '@/lib/time'
import { eventKinds, type EventKind } from './event'

const day = 24 * 60 * 60 * 1000
const mostDays = 60

const upTo = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`)
const id = z.int().positive()
const version = z.int().positive()
const kinds = Object.keys(eventKinds) as [EventKind, ...EventKind[]]

/** Nobody plans an event for the year 0227, but fingers do. */
const date = z.iso
  .date('Choose a date.')
  .refine((value) => value >= '2010-01-01' && value < '2100-01-01', 'Check the year.')
const time = z.string('Choose a time.').regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.')
const moment = z
  .string()
  .regex(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/, 'Choose a day and a time.')
  .transform((value) => fromNepalInput(value.slice(0, 10), value.slice(11)))

/** People paste the whole address, or write it as it stands on the page. */
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value.replace(/^(.*\/)?events\//, '').replace(/^\/+|\/+$/g, ''))
  .pipe(
    z
      .string()
      .min(1, 'Write a link, like first-website.')
      .max(80, 'Use at most 80 characters.')
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Use small letters, numbers and dashes, like first-website.',
      )
      // The dashboard reads /dashboard/events/2027 as the event with that number.
      .regex(/\D/, 'Use a letter too, like web-2027.'),
  )

const step = z.strictObject({
  /** 0 is the first day of the event. */
  day: z.string().regex(/^\d{1,2}$/),
  time,
  title: upTo(120).min(1, 'Fill this in.'),
  details: upTo(300),
  isBreak: z.boolean(),
})
export type Step = z.input<typeof step>

const typed = {
  title: upTo(120).min(1, 'Fill this in.'),
  slug,
  date,
  starts: time,
  ends: time,
  lastDay: date.optional(),
  place: upTo(120),
  kind: z.enum(kinds, 'Choose one.'),
  summary: upTo(300),
  coverKey,
  coverId: pictureId,
  blocks: blocksField,
  schedule: z.array(step).max(60, 'Use at most 60 lines.'),
}
/** What the form holds. A missing last day means that the event ends on the day it starts. */
export type Details = z.input<z.ZodObject<typeof typed>>

/** Everything about the page of an event. It gives the columns of the database. */
export const detailsSchema = z
  .strictObject({
    ...typed,
    id: id.optional(),
    version: version.optional(),
    publish: z.boolean().default(false),
    /** What the form said when the button was pressed. */
    wasPublished: z.boolean().default(false),
  })
  .transform((values, context) => {
    const wrong = (field: string, message: string) =>
      context.addIssue({ code: 'custom', path: field.split('.'), message })
    const { date: first, starts, ends, lastDay = first, schedule, coverKey, coverId } = values
    const startsAt = fromNepalInput(first, starts)
    const endsAt = fromNepalInput(lastDay, ends)
    const length = Date.parse(endsAt) - Date.parse(startsAt)

    if (lastDay < first) wrong('lastDay', 'The last day is before the first day.')
    else if (length <= 0) {
      wrong(
        'ends',
        'The end is not after the start. Does it end on another day? Tick the box below.',
      )
    } else if (length > mostDays * day) wrong('lastDay', 'This is longer than two months.')

    const steps = schedule.map((one, index) => {
      const at = Date.parse(fromNepalInput(first, one.time)) + Number(one.day) * day
      if (at < Date.parse(startsAt)) wrong(`schedule.${index}.time`, 'The event starts later.')
      else if (length > 0 && at >= Date.parse(endsAt)) {
        wrong(`schedule.${index}.time`, 'The event is over by then.')
      }
      const { title, details, isBreak } = one
      return { starts_at: new Date(at).toISOString(), title, details, is_break: isBreak }
    })

    const { id, version, publish, wasPublished, title, slug, kind, place, summary, blocks } = values
    return {
      id,
      version,
      publish,
      wasPublished,
      event: {
        title,
        slug,
        kind,
        place,
        summary,
        blocks,
        starts_at: startsAt,
        ends_at: endsAt,
        cover_key: coverKey,
        cover_id: coverId,
        ...(publish && { state: 'published' }),
      },
      steps,
    }
  })

const googleForm = z
  .string()
  .trim()
  .max(500)
  .regex(
    /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)\S+$/,
    'Use the link of the form. It starts with https://docs.google.com/forms or https://forms.gle.',
  )
const window = { opens: moment.optional(), closes: moment.optional() }
const event = { id, version }

/**
 * How people sign up. What a choice does not use stays in the database as it is, so going back to
 * it brings the old settings back.
 */
export const registrationSchema = z
  .discriminatedUnion('way', [
    z.strictObject({ ...event, way: z.literal('none') }),
    z.strictObject({ ...event, ...window, way: z.literal('google'), googleForm }),
    z.strictObject({
      ...event,
      ...window,
      way: z.literal('form'),
      seats: z.coerce
        .number('Write a number.')
        .int('Write a whole number.')
        .min(1, 'Use 1 or more. Leave it empty for no limit.')
        .max(5_000, 'Use 5000 or less.')
        .optional(),
      waitingList: z.boolean(),
    }),
  ])
  .superRefine((values, context) => {
    if (values.way === 'none' || !values.opens || !values.closes) return
    if (values.closes <= values.opens) {
      context.addIssue({
        code: 'custom',
        path: ['closes'],
        message: 'Sign-up closes before it opens.',
      })
    }
  })
  .transform((values) => {
    const { id, version, way } = values
    if (way === 'none') return { id, version, event: { registration: way } }
    const { opens = null, closes = null } = values
    const when = { registration: way, opens_at: opens, closes_at: closes }
    if (way === 'google')
      return { id, version, event: { ...when, google_form_url: values.googleForm } }
    const { seats = null, waitingList } = values
    return { id, version, event: { ...when, seat_limit: seats, waiting_list: waitingList } }
  })

export const stepSchema = z.strictObject({
  id,
  to: z.enum(['publish', 'take-back', 'delete', 'bring-back']),
})
export const eventIdSchema = z.strictObject({ id })

export const cancelSchema = z.strictObject({
  id,
  reason: upTo(500).min(1, 'Tell people why.'),
})
export const closeSchema = z.strictObject({ id, closed: z.boolean() })
export const copySchema = z.strictObject({ id, title: upTo(120).min(1, 'Fill this in.'), date })
