import type { Metadata, Route } from 'next'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { Row, Rows } from '@/components/dashboard/row'
import { staffPage } from '@/components/dashboard/staff-page'
import { FilterChipLink } from '@/components/filter-chip'
import { TextLink } from '@/components/link'
import { arenaNames, arenas, type Arena } from '@/features/dristi/arena'
import { arenaStage } from '@/features/dristi/stage'
import { StateBox } from '@/features/dristi/state-box'
import { eventPart } from '@/features/events/event-head'
import { arenaPage, festivalPage, works } from '@/features/scores/addresses'
import { eventsToChoose, festivalPlan, festivals } from '@/features/scores/festivals'
import { PlanButton } from '@/features/scores/plan-button'
import {
  festivalInFront,
  missingInArena,
  missingInFestival,
  type FestivalPlan,
  type Missing,
} from '@/features/scores/plan'
import { OwnHackathons } from '@/features/scores/own-hackathons'
import { stages } from '@/features/scores/stages'
import { siteSettings } from '@/features/site/queries'
import { env } from '@/lib/env'
import { rightNow } from '@/lib/made-at'
import { amount, formatDay, formatMoment, formatTimes } from '@/lib/time'

export const metadata: Metadata = { title: 'Dristi' }
export const instant = false

const icons = { hackathon: 'code', ctf: 'terminal', games: 'trophy' } as const

export default staffPage<PageProps<'/dashboard/dristi'>>(
  { right: 'scores' },
  async ({ searchParams }) => {
    const [all, now, { festival: asked }] = await Promise.all([
      festivals(),
      rightNow(),
      searchParams,
    ])
    const inFront = festivalInFront(all, now)?.id
    const plan =
      (Number(asked) && (await festivalPlan(Number(asked)))) ||
      (inFront && (await festivalPlan(inFront)))
    if (!plan) return <NoFestival now={now} />

    const [options, settings] = await Promise.all([eventsToChoose(), siteSettings()])
    const days = [...new Set([formatDay(plan.startsAt), formatDay(plan.endsAt)])].join(' to ')
    return (
      <>
        <PageHead title="Dristi" text={`${plan.title}, ${days}`}>
          <ButtonLink href={eventPart(plan.id, 'details')} variant="secondary" size="md">
            Change the dates
          </ButtonLink>
          <ButtonLink href="/dristi" prefetch={false} variant="secondary" size="md">
            See the page
          </ButtonLink>
        </PageHead>
        <StateBox festival={plan.id} />
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <Box title="Events, teams and scores">
            <Rows>
              {arenas.map((arena) => {
                const part = plan.arenas[arena]
                const event = part?.event
                const stage = event && stages[arenaStage(event, now)]
                return (
                  <Row
                    key={arena}
                    strong
                    icon={icons[arena]}
                    title={
                      event ? (
                        <TextLink look="inline" href={arenaPage(event.id)}>
                          {event.title}
                        </TextLink>
                      ) : (
                        arenaNames[arena]
                      )
                    }
                    text={
                      event ? (
                        <>
                          {whenIs(event)}
                          <br />
                          {amount(event.teams, 'team')} of up to{' '}
                          {amount(part.teamSize, 'person', 'people')}
                          <span className="mt-1 flex flex-wrap gap-x-4">
                            <TextLink href={arenaPage(event.id)}>
                              Teams and scores<span className="sr-only"> of {event.title}</span>
                            </TextLink>
                            <TextLink href={arenaPage(event.id, works[arena].path)}>
                              {works[arena].label}
                              <span className="sr-only"> of {event.title}</span>
                            </TextLink>
                          </span>
                        </>
                      ) : (
                        'No event chosen'
                      )
                    }
                  >
                    {stage && <Badge tone={stage.tone}>{stage.words}</Badge>}
                    <PlanButton
                      festival={plan.id}
                      arena={arena}
                      now={part && { event: part.event.id, teamSize: part.teamSize }}
                      options={options
                        .filter((option) => option.arena === arena)
                        .map(({ id, title, startsAt, isPublished }) => ({
                          value: String(id),
                          label: `${title}, ${formatDay(startsAt)}${isPublished ? '' : ' (draft)'}`,
                        }))}
                    />
                  </Row>
                )
              })}
            </Rows>
          </Box>
          <BeforeTheDay plan={plan} now={now} registrationOn={settings.registrationOn} />
        </div>
        <OwnHackathons now={now} />
        {all.length > 1 && (
          <nav aria-label="Every Dristi" className="grid grid-cols-1 gap-3">
            <h2 className="type-heading-sm">Every Dristi</h2>
            <ul className="flex flex-wrap gap-2">
              {all.map(({ id, title, startsAt }) => (
                <li key={id} className="max-w-full min-w-0">
                  <FilterChipLink
                    href={festivalPage(id)}
                    selected={id === plan.id}
                    className="max-w-full"
                  >
                    <span className="truncate">
                      {title}, {formatDay(startsAt)}
                    </span>
                  </FilterChipLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </>
    )
  },
)

const whenIs = ({ startsAt, endsAt }: { startsAt: string; endsAt: string }) =>
  formatDay(startsAt) === formatDay(endsAt)
    ? `${formatDay(startsAt)}, ${formatTimes(startsAt, endsAt)}`
    : `${formatMoment(startsAt)} to ${formatMoment(endsAt)}`

function NoFestival({ now }: { now: number }) {
  return (
    <>
      <PageHead title="Dristi" text="Say what visitors see, and run the teams and scores.">
        <ButtonLink href="/dristi" prefetch={false} variant="secondary" size="md">
          See the page
        </ButtonLink>
      </PageHead>
      <StateBox />
      <EmptyBox
        title="No festival yet"
        text="Make an event of the kind Festival first. Then you choose its hackathon, CTF and games here."
      >
        <ButtonLink href="/dashboard/events/new">New event</ButtonLink>
      </EmptyBox>
      <OwnHackathons now={now} />
    </>
  )
}

function BeforeTheDay({
  plan,
  now,
  registrationOn,
}: {
  plan: FestivalPlan
  now: number
  registrationOn: boolean
}) {
  const hearsGitHub = Boolean(env.GITHUB_WEBHOOK_SECRET)
  const groups: { title: string; list: Missing[]; id: number; arena?: Arena }[] = [
    { title: 'The festival', list: missingInFestival(plan, { registrationOn }), id: plan.id },
    ...arenas.map((arena) => {
      const event = plan.arenas[arena]?.event
      return {
        ...{ title: arenaNames[arena], arena, id: event?.id ?? 0 },
        list: event
          ? missingInArena(arena, event, { now, hearsGitHub, opensAt: plan.startsAt })
          : [{ text: 'No event chosen.', where: null }],
      }
    }),
  ].filter(({ list }) => list.length > 0)
  const isOver = Date.parse(plan.endsAt) <= now
  const count = groups.reduce((sum, { list }) => sum + list.length, 0)

  return (
    <Box
      title="Still to do"
      side={count > 0 && !isOver && <Badge tone="warning">{count} missing</Badge>}
    >
      {isOver ? (
        <p className="type-body-md text-muted">This festival is over.</p>
      ) : count === 0 ? (
        <Alert tone="success" title="Everything is ready">
          Nothing is missing at the moment.
        </Alert>
      ) : (
        <>
          {groups.map(({ title, list, id, arena }) => (
            <section key={title} className="grid grid-cols-1 gap-2">
              <h3 className="type-label-lg">{title}</h3>
              <ul className="grid grid-cols-1 gap-2">
                {list.map(({ text, where }) => (
                  <li
                    key={text}
                    className="border-l-2 border-strong pl-3 type-body-md wrap-anywhere"
                  >
                    {text}{' '}
                    {where && (
                      <TextLink look="inline" href={fix(where, id, arena)}>
                        {fixWords[where]}
                      </TextLink>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </Box>
  )
}

type Where = NonNullable<Missing['where']>
const fixWords: Record<Where, string> = {
  event: 'Open the event',
  'sign-up': 'Open sign-up',
  arena: 'Open the teams',
  work: 'Open the list',
}

function fix(where: Where, id: number, arena?: Arena): Route {
  if (where === 'event') return eventPart(id, 'details')
  if (where === 'sign-up') return eventPart(id, 'registration')
  return arena && where === 'work' ? arenaPage(id, works[arena].path) : arenaPage(id)
}
