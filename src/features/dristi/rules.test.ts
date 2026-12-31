import { describe, expect, test } from 'vitest'
import type { Match } from './board'
import { brackets, winnerOf } from './bracket'
import { drawChart } from './chart'
import { timeLeft } from './time-left'
import { rankGames } from './rank-games'
import { arenaStage, festivalMoments, festivalStage, isWatched } from './stage'
import { ago, categoryName, count, list, timer } from './words'

const minute = 60_000
const hour = 60 * minute
/** Nepal is 5 hours and 45 minutes ahead. */
const nepal = (text: string) => new Date(`${text}+05:45`).toISOString()
const at = (text: string) => Date.parse(nepal(text))

describe('the stage of the festival', () => {
  const part = (arena: 'hackathon' | 'ctf' | 'games', from: string, to: string) => ({
    arena,
    startsAt: nepal(from),
    endsAt: nepal(to),
  })
  const festival = {
    startsAt: nepal('2030-03-01T10:00'),
    endsAt: nepal('2030-03-03T17:00'),
    arenas: [
      part('hackathon', '2030-03-01T11:00', '2030-03-02T10:00'),
      part('ctf', '2030-03-02T11:00', '2030-03-02T15:00'),
      part('games', '2030-03-03T12:00', '2030-03-03T18:00'),
    ],
  }
  const stage = (time: string) => festivalStage(festival, at(time))

  test('counts down to the first start', () => {
    expect(stage('2030-03-01T09:59')).toEqual({ is: 'before', startsAt: at('2030-03-01T10:00') })
  })

  test.each([
    ['2030-03-01T10:00', 1, [], 'hackathon'],
    ['2030-03-01T11:00', 1, ['hackathon'], 'ctf'],
    ['2030-03-02T00:00', 2, ['hackathon'], 'ctf'],
    ['2030-03-02T10:30', 2, [], 'ctf'],
    ['2030-03-02T11:00', 2, ['ctf'], 'games'],
    ['2030-03-03T17:59', 3, ['games'], undefined],
  ])('at %s it is day %i', (time, day, now, next) => {
    const found = stage(time)
    if (found.is !== 'on') throw new Error(found.is)
    expect(found.day).toBe(day)
    expect(found.now.map(({ arena }) => arena)).toEqual(now)
    expect(found.next?.arena).toBe(next)
  })

  test('ends with its last event, even when that one ends later than the festival', () => {
    expect(stage('2030-03-03T18:00')).toEqual({ is: 'over', endsAt: at('2030-03-03T18:00') })
  })

  test('changes at every start and every end', () => {
    expect(new Set(festivalMoments(festival)).size).toBe(8)
  })

  test('an event is on from its start until just before its end', () => {
    const [ctf] = festival.arenas.slice(1)
    const stages = ['10:59', '11:00', '14:59', '15:00'].map((time) =>
      arenaStage(ctf!, at(`2030-03-02T${time}`)),
    )
    expect(stages).toEqual(['before', 'on', 'on', 'over'])
  })

  test('scores are watched a little before the start and three hours after the end', () => {
    const [ctf] = festival.arenas.slice(1)
    const watched = ['10:44', '10:45', '17:59', '18:00'].map((time) =>
      isWatched(ctf!, at(`2030-03-02T${time}`)),
    )
    expect(watched).toEqual([false, true, true, false])
  })
})

describe('words', () => {
  test.each([
    [-hour, 'just now'],
    [4_999, 'just now'],
    [12_000, '12 seconds ago'],
    [minute, '1 minute ago'],
    [59 * minute, '59 minutes ago'],
    [2 * hour, '2 hours ago'],
    [24 * hour, '1 day ago'],
  ])('%i ms is %s', (ms, words) => expect(ago(ms)).toBe(words))

  test('a timer counts hours past one day and stops at zero', () => {
    expect([timer(5_048_000), timer(30 * hour), timer(-5)]).toEqual([
      '01:24:08',
      '30:00:00',
      '00:00:00',
    ])
  })

  test('the tiles show days, hours, minutes and seconds, and never minus', () => {
    expect(timeLeft(33 * 24 * hour + 8 * hour + 45 * minute + 7000)).toEqual([
      '33',
      '08',
      '45',
      '07',
    ])
    expect(timeLeft(1)).toEqual(['00', '00', '00', '01'])
    expect(timeLeft(24 * hour - 1)).toEqual(['01', '00', '00', '00'])
    expect(timeLeft(120 * 24 * hour)[0]).toBe('120')
    expect(timeLeft(-5)).toEqual(['00', '00', '00', '00'])
  })

  test('counts, lists and categories read like a sentence', () => {
    expect([count(1, 'team'), count(0, 'team'), count(2, 'match', 'matches')]).toEqual([
      '1 team',
      '0 teams',
      '2 matches',
    ])
    expect(list(['CTF', 'Games'])).toBe('CTF and Games')
    expect(categoryName('reverse-engineering')).toBe('Reverse engineering')
  })
})

describe('the bracket', () => {
  let id = 0
  const match = (round: number, slot: number, more: Partial<Match> = {}): Match => ({
    id: ++id,
    game: 'Chess',
    round,
    slot,
    team1: 'Red',
    team2: 'Blue',
    score1: null,
    score2: null,
    state: 'next',
    at: null,
    ...more,
  })
  const shape = (matches: Match[]) =>
    brackets(matches)[0]?.rounds.map(({ title, cells }) => [
      title,
      ...cells.map((cell) => (cell ? `${cell.number}${cell.match ? '' : '?'}` : '-')),
    ])

  test('shows the matches that will come', () => {
    expect(shape([match(1, 1), match(1, 2), match(1, 3), match(1, 4), match(2, 1)])).toEqual([
      ['Quarter-finals', '1', '2', '3', '4'],
      ['Semi-finals', '5', '6?'],
      ['Final', '7?'],
    ])
  })

  test('leaves the place of a team without a first match empty', () => {
    expect(shape([match(1, 1), match(1, 3), match(2, 2)])).toEqual([
      ['Quarter-finals', '1', '-', '2', '-'],
      ['Semi-finals', '3?', '4'],
      ['Final', '5?'],
    ])
  })

  test('one match is the final', () => {
    expect(shape([match(1, 1)])).toEqual([['Final', '1']])
  })

  test('starts with the first round that has a match', () => {
    expect(shape([match(2, 1), match(2, 2)])).toEqual([
      ['Semi-finals', '1', '2'],
      ['Final', '3?'],
    ])
  })

  test('a round far away does not fill the page with empty places', () => {
    expect(shape([match(1, 1), match(20, 500)])).toEqual([
      ['Round 1', '1'],
      ['Round 20', '2'],
    ])
  })

  test('keeps the games apart', () => {
    const games = brackets([match(1, 1), match(1, 1, { game: 'Carrom' })])
    expect(games.map(({ game }) => game)).toEqual(['Chess', 'Carrom'])
  })

  test('the board of one game counts only that game', () => {
    const team = (id: number, name: string, points: number, games: Record<string, number>) => ({
      ...{ id, name, points, games },
      ...{ people: 2, place: id },
    })
    const board = {
      ...{ at: '', event: 1 },
      teams: [
        team(1, 'Red', 6, { Chess: 0, Carrom: 6 }),
        team(2, 'Blue', 3, { Chess: 3 }),
        team(3, 'Green', 0, { Carrom: 0 }),
      ],
      matches: [match(1, 1, { state: 'done', score1: 0, score2: 1 })],
    }
    const rows = (game?: string) =>
      rankGames(board, game).map((one) => [one.place, one.name, one.points, one.stat].join(' '))
    expect(rows()).toEqual(['1 Red 6 0 wins', '2 Blue 3 1 win', '3 Green 0 0 wins'])
    expect(rows('Chess')).toEqual(['1 Blue 3 1 win', '2 Red 0 0 wins'])
    expect(rows('Carrom')).toEqual(['1 Red 6 0 wins', '2 Green 0 0 wins'])
  })

  test('only a finished match has a winner', () => {
    expect(winnerOf(match(1, 1, { state: 'live', score1: 2, score2: 0 }))).toBeNull()
    expect(winnerOf(match(1, 1, { state: 'done', score1: 0, score2: 2 }))).toBe(2)
    expect(winnerOf(match(1, 1, { state: 'done', score1: 2, score2: 1 }))).toBe(1)
  })
})

describe('the chart', () => {
  const steps = [
    { at: new Date(hour).toISOString(), total: 100 },
    { at: new Date(2 * hour).toISOString(), total: 300 },
  ]

  test('climbs in steps and stops at this moment', () => {
    const chart = drawChart([{ team: 'Red', steps }], 0, 4 * hour, 3 * hour)
    expect(chart?.marks).toEqual([
      { total: 300, y: 0 },
      { total: 200, y: 33.33 },
      { total: 100, y: 66.67 },
      { total: 0, y: 100 },
    ])
    expect(chart?.paths).toEqual([{ team: 'Red', total: 300, path: 'M0 100H25V66.67H50V0H75' }])
  })

  test('stays inside, whatever the scores and the clock say', () => {
    const wild = [{ at: new Date(9 * hour).toISOString(), total: -50 }, ...steps]
    const chart = drawChart([{ team: 'Red', steps: wild }], 0, 4 * hour, 9 * hour)
    expect(chart?.paths[0]?.path).toBe('M0 100H100V100H25V66.67H50V0H100')
  })

  test('never runs back when the clock of a phone is behind', () => {
    const chart = drawChart([{ team: 'Red', steps }], 0, 4 * hour, hour)
    expect(chart?.paths[0]?.path).toBe('M0 100H25V66.67H50V0H50')
  })

  test.each([
    [1, [1, 0]],
    [7, [10, 5, 0]],
    [1500, [1500, 1000, 500, 0]],
    [1600, [2000, 1000, 0]],
  ])('for %i points the marks are %j', (total, marks) => {
    const chart = drawChart([{ team: 'Red', steps: [{ at: steps[0]!.at, total }] }], 0, hour, hour)
    expect(chart?.marks.map((mark) => mark.total)).toEqual(marks)
  })

  test('nothing to draw is nothing', () => {
    expect(drawChart([], 0, hour, hour)).toBeNull()
    expect(drawChart([{ team: 'Red', steps: [] }], 0, hour, hour)).toBeNull()
  })
})
