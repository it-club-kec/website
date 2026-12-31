import { mixed, paint } from './colors'
import type { Shape } from './designs'
import { mark } from './mark'
import { box, type Path, placed, polygon } from './path'

const { white, ink, soft, volt, ember } = paint

const letters = `
###.#####.....####.#.....#...#.####.
.#....#......#.....#.....#...#.#...#
.#....#......#.....#.....#...#.#...#
.#....#......#.....#.....#...#.####.
.#....#......#.....#.....#...#.#...#
.#....#......#.....#.....#...#.#...#
###...#.......####.#####..###..####.`
  .trim()
  .split('\n')
const days = (which: (column: number, row: number) => boolean): Path =>
  Array.from({ length: 51 * 7 }, (_, at) => [Math.floor(at / 7), at % 7] as const).flatMap(
    ([column, row]) => (which(column, row) ? box(40 + 15 * column, 112 + 15 * row, 12, 12) : []),
  )
const written = (column: number, row: number) => letters[row]?.[column - 7] === '#'
const busy = (column: number, row: number) =>
  (column === 4 && row === 0) || (column === 50 && row === 6)
/** A year of work on GitHub that spells the name of the club. */
export const contributions: Shape[] = [
  { path: days((column, row) => !written(column, row) && !busy(column, row)), fill: soft },
  { path: days(written), fill: volt },
  { path: days(busy), fill: ember },
]

/** Only a picture: it has no points on it, so it says nothing about the person. */
const tiles = ['####', '#.#.', '..#.', '....', '....'].flatMap((row, down) =>
  [...row].map((sign, at) => ({ on: sign === '#', x: 522 + 72 * at, y: 76 + 56 * down })),
)
export const board: Shape[] = [
  { path: tiles.flatMap(({ on, x, y }) => (on ? box(x, y, 64, 48) : [])), fill: volt },
  {
    path: tiles.flatMap(({ on, x, y }) => (on ? [] : box(x + 0.5, y + 0.5, 63, 47))),
    line: { color: mixed(white, ink, 0.36), width: 1 },
  },
  {
    path: tiles.flatMap(({ on, x, y }): Path =>
      on
        ? [
            ['M', x + 25, y + 25],
            ['L', x + 30, y + 30],
            ['L', x + 40, y + 18],
          ]
        : [],
    ),
    line: { color: ink, width: 3 },
  },
  { path: box(522.5, 372.5, 279, 31), line: { color: volt, width: 1 } },
]

const pad = (x: number, y: number): Path =>
  polygon(
    ...[
      [-2, -5],
      [2, -5],
      [5, -2],
      [5, 2],
      [2, 5],
      [-2, 5],
      [-5, 2],
      [-5, -2],
    ].map(([right = 0, down = 0]): [number, number] => [x + right, y + down]),
  )
const legs = [
  { from: -44, to: -76, up: 178, side: 130 },
  { from: -22, to: -38, up: 200, side: 116 },
  { from: 0, to: 0, up: 156, side: 136 },
  { from: 22, to: 38, up: 200, side: 116 },
  { from: 44, to: 76, up: 178, side: 130 },
]
const middle = { x: 680, y: 232 }
const wires = [0, 90, 180, 270].flatMap((turn) =>
  legs.map(({ from, to, up, side }) => {
    const long = turn % 180 ? side : turn ? up - 12 : up
    const bend = 74 + Math.abs(to - from)
    const path: Path = [
      ['M', from, -60],
      ['L', from, -74],
      ['L', to, -bend],
      ['L', to, -long],
    ]
    const [end] = placed([['M', to, -long]], middle.x, middle.y, 1, turn)
    return {
      path: placed(path, middle.x, middle.y, 1, turn),
      pad: end && end[0] === 'M' ? pad(end[1], end[2]) : [],
      neon: Math.abs(to) !== 38,
    }
  }),
)
const line = { color: ink, width: 2 }
export const circuit: Shape[] = [
  { path: wires.flatMap(({ path }) => path), line },
  { path: wires.flatMap(({ pad: one, neon }) => (neon ? one : [])), fill: volt, line },
  { path: wires.flatMap(({ pad: one, neon }) => (neon ? [] : one)), fill: ink, line },
  { path: polygon([620, 172], [724, 172], [740, 188], [740, 292], [620, 292]), fill: ink },
  { path: placed(mark, 651.5, 197, 57 / 71.56), fill: volt },
]

export const classicFrame: Shape[] = [
  { path: polygon([406, 0], [470, 0], [842, 372], [842, 436]), fill: volt },
  { path: polygon([470, 0], [842, 0], [842, 372]), fill: ink },
  { path: polygon([436, 595], [372, 595], [0, 223], [0, 159]), fill: volt },
  { path: polygon([372, 595], [0, 595], [0, 223]), fill: ink },
  {
    path: polygon([36, 36], [770, 36], [806, 72], [806, 559], [72, 559], [36, 523]),
    fill: white,
    line: { color: volt, width: 2 },
  },
  {
    path: polygon(
      [258.5, 151],
      [571.5, 151],
      [583.5, 163],
      [583.5, 193],
      [270.5, 193],
      [258.5, 181],
    ),
    fill: volt,
  },
]

/** The left one of the two brackets. */
export const half = polygon(
  [72, 0],
  [96, 0],
  [96, 24],
  [44, 76],
  [96, 128],
  [96, 152],
  [72, 152],
  [0, 80],
  [0, 72],
)

export const tickets: Shape[] = [
  {
    path: polygon(
      ...([
        [30, 30],
        [596, 30],
        [596, 46],
        [608, 46],
        [608, 549],
        [596, 549],
        [596, 565],
        [30, 565],
      ] as [number, number][]),
    ),
    fill: white,
  },
  {
    path: polygon(
      [620, 30],
      [812, 30],
      [812, 565],
      [620, 565],
      [620, 549],
      [608, 549],
      [608, 46],
      [620, 46],
    ),
    fill: volt,
  },
  { path: Array.from({ length: 27 }, (_, at) => box(604, 62 + 18 * at, 8, 8)).flat(), fill: ink },
  { path: placed(mark, 680, 410, 105.9 / 71.56), fill: ink },
]
