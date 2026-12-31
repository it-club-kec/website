type Row = {
  starts_at: string
  ends_at: string
  closes_at: string | null
  /** `dristi_opens` of the database: null, a time, or 'infinity' while nobody knows the date. */
  held_until: string | null
}

/**
 * An event of Dristi is never on before Dristi itself. It starts when the festival opens, and one that would be
 * over by then keeps its length. Sign-up keeps its real end, because the database closes it then.
 */
export function openTimes({ starts_at, ends_at, closes_at, held_until }: Row) {
  const planned = { startsAt: starts_at, endsAt: ends_at, closesAt: closes_at }
  if (held_until === 'infinity') return { ...planned, hasNoDate: true as const }
  if (!held_until) return planned
  const [starts, ends, opens] = [starts_at, ends_at, held_until].map((time) => Date.parse(time))
  const closesFirst = closes_at !== null && Date.parse(closes_at) < starts!
  return {
    startsAt: held_until,
    endsAt: ends! > opens! ? ends_at : new Date(opens! + ends! - starts!).toISOString(),
    closesAt: closesFirst ? closes_at : starts_at,
    isHeld: true as const,
  }
}
