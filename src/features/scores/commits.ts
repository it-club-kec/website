type Push = { received_at: string }

const hour = 60 * 60 * 1000
const shownHours = 10

/**
 * What the messages of GitHub say about one team. All commits of one message have the same time, so
 * a time is a push. Like on the public board, only commits during the event count.
 */
export function countCommits(
  rows: Push[],
  event: { startsAt: string; endsAt: string },
  now: number,
) {
  const [from, to] = [Date.parse(event.startsAt), Date.parse(event.endsAt)]
  const all = rows.map(({ received_at }) => Date.parse(received_at)).sort((a, b) => a - b)
  const times = all.filter((at) => at >= from && at <= to)
  const until = Math.min(now, to)
  const last = all.at(-1)
  return {
    commits: times.length,
    pushes: new Set(times).size,
    /** Commits of the last ten hours, the oldest hour first. */
    hours: Array.from({ length: shownHours }, (_, index) => {
      const end = until - (shownHours - 1 - index) * hour
      return times.filter((at) => at > end - hour && at <= end).length
    }),
    /** The last message at any time, so a test before the event shows that it works. */
    lastAt: last === undefined ? null : new Date(last).toISOString(),
  }
}
export type CommitCount = ReturnType<typeof countCommits>
