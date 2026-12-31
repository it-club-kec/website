import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { Row, Rows } from '@/components/dashboard/row'
import { TextLink } from '@/components/link'
import { arenaStage } from '@/features/dristi/stage'
import { eventPart } from '@/features/events/event-head'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { env } from '@/lib/env'
import { amount, formatDay, formatMoment } from '@/lib/time'
import { arenaPage } from './addresses'
import { OwnButton } from './own-button'
import { stages } from './stages'

async function hackathons() {
  const db = await sessionDb()
  return must(
    await db
      .from('events')
      .select(
        `id, title, state, starts_at, ends_at, registration, teams(count),
        part:festival_events!festival_events_event_id_fkey(festival_id, team_size, scoring)`,
      )
      .eq('kind', 'hackathon')
      .is('deleted_at', null)
      .order('starts_at', { ascending: false })
      .limit(60),
  )
}

/** Hackathons that are not part of Dristi. */
export async function OwnHackathons({ now }: { now: number }) {
  const all = await hackathons()
  const own = all.filter(({ part }) => part?.festival_id === null)
  const free = all.filter(({ part, ends_at }) => !part && Date.parse(ends_at) > now)
  const isCounted = own.some(
    ({ part, ends_at }) => part?.scoring === 'commits' && Date.parse(ends_at) > now,
  )
  return (
    <Box
      title="Hackathons outside Dristi"
      side={
        <OwnButton
          options={free.map(({ id, title, starts_at, state }) => ({
            value: String(id),
            label: `${title}, ${formatDay(starts_at)}${state === 'published' ? '' : ' (draft)'}`,
          }))}
        />
      }
    >
      {isCounted && !env.GITHUB_TOKEN && (
        <Alert tone="warning" title="Commits arrive slowly">
          Without a GitHub token the website reads only one repository a minute, and at most 60 an
          hour. The person who looks after the website has to set GITHUB_TOKEN before the event.
        </Alert>
      )}
      {own.length === 0 ? (
        <p className="type-body-md text-muted">
          Teams can sign up for any hackathon, get a team code and stand on a board of their own.
          Make the event first, then add it here.
        </p>
      ) : (
        <Rows>
          {own.map(({ id, title, state, starts_at, ends_at, registration, teams, part }) => {
            const event = { startsAt: starts_at, endsAt: ends_at }
            const stage = stages[arenaStage(event, now)]
            const { team_size, scoring } = part!
            const count = teams[0]?.count ?? 0
            return (
              <Row
                key={id}
                strong
                icon="code"
                title={
                  <TextLink look="inline" href={arenaPage(id)}>
                    {title}
                  </TextLink>
                }
                text={
                  <>
                    {formatMoment(starts_at)} to {formatMoment(ends_at)}
                    <br />
                    {amount(count, 'team')} of up to {amount(team_size, 'person', 'people')}.{' '}
                    {scoring === 'commits' ? 'Commits count.' : 'Judges give points.'}
                    {state !== 'published' && ' The event is a draft, so nobody sees it.'}
                    {registration !== 'form' && (
                      <>
                        {' '}
                        Sign-up on the website is off.{' '}
                        <TextLink look="inline" href={eventPart(id, 'registration')}>
                          Open sign-up
                        </TextLink>
                      </>
                    )}
                    <span className="mt-1 flex flex-wrap gap-x-4">
                      <TextLink href={arenaPage(id)}>
                        Teams<span className="sr-only"> of {title}</span>
                      </TextLink>
                      <TextLink href={arenaPage(id, 'repositories')}>
                        Repositories<span className="sr-only"> of {title}</span>
                      </TextLink>
                    </span>
                  </>
                }
              >
                <Badge tone={stage.tone}>{stage.words}</Badge>
                <OwnButton now={{ event: id, title, teamSize: team_size, scoring, teams: count }} />
              </Row>
            )
          })}
        </Rows>
      )}
    </Box>
  )
}
