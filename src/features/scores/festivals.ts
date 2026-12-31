import 'server-only'
import { notFound } from 'next/navigation'
import { arenas, isArena, type Arena } from '@/features/dristi/arena'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import type { FestivalPlan, PlannedEvent } from './plan'

const newest = 12

/** The newest festivals, drafts too. */
export async function festivals() {
  const db = await sessionDb()
  const rows = must(
    await db
      .from('events')
      .select(
        'id, title, starts_at, ends_at, arenas:festival_events!festival_events_festival_id_fkey(count)',
      )
      .eq('kind', 'festival')
      .is('deleted_at', null)
      .order('starts_at', { ascending: false })
      .limit(newest),
  )
  return rows.map(({ id, title, starts_at, ends_at, arenas }) => ({
    ...{ id, title, startsAt: starts_at, endsAt: ends_at },
    hasArenas: (arenas[0]?.count ?? 0) > 0,
  }))
}

export async function festivalPlan(id: number): Promise<FestivalPlan | null> {
  const db = await sessionDb()
  const [festival, parts] = await Promise.all([
    db
      .from('events')
      .select('id, title, state, starts_at, ends_at')
      .eq('id', id)
      .eq('kind', 'festival')
      .is('deleted_at', null)
      .maybeSingle(),
    db
      .from('festival_events')
      .select(
        `arena, team_size, event:events!festival_events_event_id_fkey(
          id, title, state, starts_at, ends_at, deleted_at, registration, closed_by_hand, closes_at,
          teams(id, blocked, repository:repositories(github_id)),
          challenges(id, title, state, opens_at, closes_at, deleted_at),
          matches(id, starts_at, state))`,
      )
      .eq('festival_id', id),
  ])
  const row = must(festival)
  if (!row) return null

  const plan: FestivalPlan = {
    ...{ id: row.id, title: row.title, isPublished: row.state === 'published' },
    ...{ startsAt: row.starts_at, endsAt: row.ends_at },
    arenas: { hackathon: null, ctf: null, games: null },
  }
  await Promise.all(
    must(parts).map(async ({ arena, team_size, event }) => {
      if (!isArena(arena) || event.deleted_at) return
      const flags =
        arena === 'ctf'
          ? must(await db.rpc('challenges_with_flag', { p_event: event.id })).map(Number)
          : []
      const teams = event.teams.filter(({ blocked }) => !blocked)
      const waiting = event.matches.filter(({ state }) => state === 'next')
      plan.arenas[arena] = {
        teamSize: team_size,
        event: {
          id: event.id,
          title: event.title,
          isPublished: event.state === 'published',
          startsAt: event.starts_at,
          endsAt: event.ends_at,
          way: event.registration as PlannedEvent['way'],
          closedByHand: event.closed_by_hand,
          closesAt: event.closes_at,
          teams: teams.length,
          challenges: event.challenges
            .filter(({ deleted_at }) => !deleted_at)
            .map((one) => ({
              title: one.title,
              isPublished: one.state === 'published',
              opensAt: one.opens_at,
              closesAt: one.closes_at,
              hasFlag: flags.includes(one.id),
            })),
          repositories: {
            missing: teams.filter(({ repository }) => !repository).length,
            silent: teams.filter(({ repository }) => repository && !repository.github_id).length,
          },
          matches: {
            total: event.matches.length,
            withoutTime: waiting.filter(({ starts_at }) => !starts_at).length,
          },
        },
      }
    }),
  )
  return plan
}

/** Events that can be one part of a festival. Teams know their part by the kind of the event. */
export async function eventsToChoose() {
  const db = await sessionDb()
  const rows = must(
    await db
      .from('events')
      .select('id, title, kind, state, starts_at')
      .in('kind', [...arenas])
      .is('deleted_at', null)
      .order('starts_at', { ascending: false })
      .limit(60),
  )
  return rows.map(({ id, title, kind, state, starts_at }) => ({
    ...{ id, title, arena: kind as Arena, startsAt: starts_at },
    isPublished: state === 'published',
  }))
}
export type EventToChoose = Awaited<ReturnType<typeof eventsToChoose>>[number]

/** The hackathon, CTF or games day behind an address, with the other parts of its festival. */
export async function arenaOr404(params: Promise<{ event: string }>) {
  const { event: text } = await params
  if (!/^\d{1,15}$/.test(text)) notFound()
  const db = await sessionDb()
  const row = must(
    await db
      .from('festival_events')
      .select(
        `arena, team_size, scoring, event:events!festival_events_event_id_fkey(
          id, slug, title, state, starts_at, ends_at, deleted_at),
        festival:events!festival_events_festival_id_fkey(id, title,
          parts:festival_events!festival_events_festival_id_fkey(arena, event_id))`,
      )
      .eq('event_id', Number(text))
      .maybeSingle(),
  )
  if (!row || row.event.deleted_at || !isArena(row.arena)) notFound()
  const { event, festival, arena } = row
  return {
    ...{ id: event.id, slug: event.slug, title: event.title, arena, teamSize: row.team_size },
    ...{ startsAt: event.starts_at, endsAt: event.ends_at },
    isPublished: event.state === 'published',
    /** Null when it is not part of Dristi. */
    festival: festival && { id: festival.id, title: festival.title },
    isByCommits: row.scoring === 'commits',
    parts: arenas.flatMap((one) => {
      const part = festival?.parts.find((other) => other.arena === one)
      return part ? [{ arena: one, id: part.event_id }] : []
    }),
  }
}
export type StaffArena = Awaited<ReturnType<typeof arenaOr404>>
