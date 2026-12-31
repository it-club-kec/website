type Timed = { startsAt: string; endsAt: string }

/** Not over yet, so an event that is running now is included. The soonest comes first. */
export const upcoming = <T extends Timed>(events: T[], now: number) =>
  events
    .filter((event) => Date.parse(event.endsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))

/** The latest comes first. */
export const past = <T extends Timed>(events: T[], now: number) =>
  events
    .filter((event) => Date.parse(event.endsAt) <= now)
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))

export const nextEvent = <T extends Timed>(events: T[], now: number) => upcoming(events, now).at(0)
