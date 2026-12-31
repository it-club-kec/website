import { mixed, paint } from './colors'
import { mark } from './mark'
import { board, circuit, classicFrame, contributions, half, tickets } from './art'
import { box, type Path, placed, polygon } from './path'

export type Shape = {
  path: Path
  fill?: string
  line?: { color: string; width: number }
  opacity?: number
}

type Part =
  | { part: 'gap'; height: number }
  | { part: 'heading'; size: number; line: number; words?: string }
  | { part: 'name'; size: number; line: number; marker?: boolean }
  | { part: 'event'; size: number; line: number }
  | { part: 'presented'; words?: string }
  | { part: 'command'; words: string }
  | { part: 'line'; width: number }
  | { part: 'facts' | 'date' | 'rule' }
  | { part: 'sentence'; size?: number; line?: number; width?: number }

/** Words with a box of their own, beside the column. They get smaller until they fit into it. */
type Written = {
  words: string | ((is: { event: string; day: string; length: string; id: string }) => string)
  voice: 'title' | 'strong' | 'text' | 'code'
  at: [x: number, y: number, width: number, height: number]
  size: number
  fill: string
  align?: 'center' | 'right'
  atBottom?: boolean
  /** Decoration that nobody has to hear or find. */
  unread?: boolean
}

export type Design = {
  name: string
  /** The filter in the dashboard. */
  group: 'Workshops' | 'Events' | 'Open source' | 'Dristi'
  heading: string
  usual: (event: string) => string
  /** The two letters every ID starts with. */
  letters: string
  facts: ('Event' | 'Date' | 'Length')[]
  labels?: { Event: string }
  paper: string
  /** The color of words, lines and signatures. Without it the dark one. */
  ink?: string
  soft: string
  /** The color of the name and the date. Without it the one of the words. */
  accent?: string
  art: Shape[]
  written?: Written[]
  logo: { x: number; y: number; width: number; mark?: string; words?: string }
  text: {
    x: number
    y: number
    width: number
    /** Where the column has to end. Without it just above the signatures. */
    end?: number
    centered: boolean
    parts: Part[]
  }
  signatures: { x: number; y: number; width: number; gap: number }
  check: number
}

/** A4 on its side, in points. */
export const page = { width: 842, height: 595 }
const { white, ink, soft, volt, ember } = paint
const club = 'organized by the KEC IT Club at Kathmandu Engineering College.'

const snake = [
  ...[0, 1, 2, 3, 4, 5].map((x) => [x, 0]),
  [5, 1],
  ...[0, 1, 2, 3, 4, 5].map((x) => [x, 2]),
  [0, 3],
  [0, 4],
  ...[0, 1, 2, 3, 4].map((x) => [x, 5]),
  [4, 6],
  ...[1, 2, 3, 4].map((x) => [x, 7]),
].flatMap(([x = 0, y = 0]) => box(597 + 32 * x, 143 + 32 * y, 30, 30))
const dots = Array.from({ length: 13 * 8 }, (_, at) =>
  box(578 + 32 * (at % 8), 92 + 32 * Math.floor(at / 8), 4, 4),
).flat()
const cut = { path: polygon([542, 523], [614, 595], [542, 595]), fill: white }

/** b is ink, v is volt and o is ember. */
const pixels = `
..bvvo.vbbbbb
v...bvbb.bvbb
....b..vvvbvb
..bb..b.bvvbb
.....v..b.bbb
.........vb.b
......b.....b
.............
........b..ob
...........v.
.......v..bbb
.............
............b`
  .trim()
  .split('\n')
const pixelArt = Object.entries({ b: ink, v: volt, o: ember }).map(([sign, fill]) => ({
  fill,
  path: pixels.flatMap((row, y) =>
    [...row].flatMap((one, x) => (one === sign ? box(558 + 20 * x, 24 + 20 * y, 20, 20) : [])),
  ),
}))

const workshop = {
  group: 'Workshops',
  heading: 'Certificate of completion',
  letters: 'WS',
  facts: ['Date', 'Length'],
  paper: white,
  soft,
  logo: { x: 40, y: 36, width: 147.3 },
  text: {
    x: 40,
    y: 118,
    width: 462,
    centered: false,
    parts: [
      { part: 'heading', size: 28, line: 36 },
      { part: 'gap', height: 8 },
      { part: 'presented' },
      { part: 'name', size: 42, line: 50 },
      { part: 'gap', height: 10 },
      { part: 'event', size: 22, line: 28 },
      { part: 'gap', height: 4 },
      { part: 'sentence' },
      { part: 'gap', height: 20 },
      { part: 'facts' },
    ],
  },
  signatures: { x: 40, y: 484, width: 462, gap: 18 },
  check: 546,
} satisfies Partial<Design>

const wide = { x: 40, y: 484, width: 762, gap: 24 }
const everything = box(0, 0, 842, 595)
const fine = [...'You read the fine print']
  .map((sign) => sign.charCodeAt(0).toString(16).padStart(2, '0'))
  .join(' ')

const place = (words: string, field: string, left: number, usual: Design['usual']) =>
  ({
    name: `Winner, ${words}`,
    group: 'Dristi',
    heading: 'Certificate of achievement',
    usual,
    letters: 'WN',
    facts: [],
    paper: ink,
    ink: white,
    soft: white,
    accent: field,
    art: [
      { path: everything, fill: ink },
      { path: box(0, 0, 842, 236), fill: field },
      { path: placed(mark, 430, -60, 456.1 / 71.56), fill: ink },
    ],
    written: [
      { words, voice: 'title', at: [36, 84, 330, 150], size: 150, fill: ink },
      {
        words: ({ event }) => event,
        voice: 'title',
        at: [left, 98, 716 - left, 112],
        size: 26,
        fill: ink,
        atBottom: true,
      },
    ],
    logo: { x: 40, y: 28, width: 136.4, mark: ink, words: ink },
    text: {
      x: 40,
      y: 258,
      width: 762,
      centered: false,
      parts: [
        { part: 'heading', size: 18, line: 24, words: 'Certificate of achievement, presented to' },
        { part: 'name', size: 42, line: 48 },
        { part: 'gap', height: 4 },
        { part: 'sentence', width: 500 },
        { part: 'gap', height: 8 },
        { part: 'date' },
      ],
    },
    signatures: wide,
    check: 546,
  }) satisfies Design

const classic = (name: string, kind: string, usual: string, letters: string) =>
  ({
    name: `Classic, ${name}`,
    group: 'Events',
    heading: `Certificate of ${kind}`,
    usual: () => usual,
    letters,
    facts: [],
    paper: white,
    soft,
    art: classicFrame,
    written: [
      {
        words: 'KATHMANDU ENGINEERING COLLEGE',
        voice: 'title',
        at: [86, 62, 670, 40],
        size: 32,
        fill: ink,
        align: 'center',
      },
      {
        words: 'Kalimati, Kathmandu',
        voice: 'text',
        at: [86, 104, 670, 18],
        size: 13,
        fill: soft,
        align: 'center',
      },
      {
        words: `Certificate of ${kind}`,
        voice: 'title',
        at: [270, 151, 302, 42],
        size: 22,
        fill: ink,
        align: 'center',
      },
    ],
    logo: { x: 68, y: 146.4, width: 140 },
    text: {
      x: 121,
      y: 211,
      width: 600,
      centered: true,
      parts: [
        { part: 'presented', words: 'Proudly presented to' },
        { part: 'gap', height: 3 },
        { part: 'name', size: 44, line: 52 },
        { part: 'gap', height: 6 },
        { part: 'line', width: 420 },
        { part: 'gap', height: 14 },
        { part: 'sentence' },
        { part: 'gap', height: 2 },
        { part: 'event', size: 22, line: 28 },
        { part: 'gap', height: 4 },
        { part: 'date' },
      ],
    },
    signatures: { x: 76, y: 468, width: 690, gap: 20 },
    check: 532,
  }) satisfies Design

/** Drawn after "Brand" and the certificate screens in Figma, without the seal of the college. */
export const designs = {
  'took-part': {
    name: 'Took part, white',
    group: 'Events',
    heading: 'Certificate of participation',
    usual: (event) => `for taking part in ${event}, ${club}`,
    letters: 'EV',
    facts: ['Event', 'Date', 'Length'],
    paper: white,
    soft,
    art: pixelArt,
    logo: { x: 40, y: 36, width: 147.3 },
    text: {
      x: 40,
      y: 122,
      width: 500,
      centered: false,
      parts: [
        { part: 'heading', size: 30, line: 38 },
        { part: 'gap', height: 8 },
        { part: 'presented' },
        { part: 'name', size: 44, line: 52 },
        { part: 'gap', height: 8 },
        { part: 'sentence' },
        { part: 'gap', height: 20 },
        { part: 'facts' },
      ],
    },
    signatures: wide,
    check: 546,
  },
  workshop: {
    ...workshop,
    name: 'Workshop, Python',
    usual: () =>
      'for finishing a workshop on variables, loops, functions and a first working program.',
    art: [
      { path: box(542, 0, 300, 595), fill: volt },
      { path: dots, fill: mixed(ink, volt, 0.35) },
      { path: snake, fill: ink },
      { path: box(604, 150, 7, 7), fill: volt },
      { path: box(666, 436, 20, 20), fill: ember },
      cut,
    ],
  },
  topic: {
    ...workshop,
    name: 'Any other topic',
    usual: () => 'for finishing this workshop of the KEC IT Club at Kathmandu Engineering College.',
    art: [
      { path: box(542, 0, 300, 595), fill: ink },
      { path: placed(mark, 582, 152.4, 220 / 71.56), fill: volt },
      cut,
    ],
  },
  volunteer: {
    name: 'Volunteer',
    group: 'Events',
    heading: 'Thank you',
    usual: (event) =>
      `for volunteering at ${event} with the KEC IT Club at Kathmandu Engineering College. It would not have happened without you.`,
    letters: 'VO',
    facts: [],
    paper: volt,
    soft: ink,
    art: [
      { path: box(0, 0, 842, 595), fill: volt },
      { path: placed(mark, 287, -37, 562 / 71.56), fill: mixed(ink, volt, 0.1) },
    ],
    logo: { x: 40, y: 40, width: 152.7 },
    text: {
      x: 40,
      y: 128,
      width: 762,
      centered: false,
      parts: [
        { part: 'heading', size: 112, line: 112 },
        { part: 'gap', height: 14 },
        { part: 'name', size: 46, line: 54 },
        { part: 'gap', height: 8 },
        { part: 'sentence', size: 15, line: 22, width: 500 },
        { part: 'gap', height: 14 },
        { part: 'date' },
      ],
    },
    signatures: { x: 40, y: 482, width: 762, gap: 24 },
    check: 544,
  },
  formal: {
    name: 'Judge or mentor',
    group: 'Events',
    heading: 'Certificate of appreciation',
    usual: (event) => `for giving time and advice at ${event}, ${club}`,
    letters: 'AP',
    facts: [],
    paper: white,
    soft,
    art: [
      {
        path: polygon([24, 24], [746, 24], [818, 96], [818, 571], [96, 571], [24, 499]),
        line: { color: ink, width: 1.5 },
      },
      {
        path: polygon([32, 32], [738, 32], [810, 104], [810, 563], [104, 563], [32, 491]),
        line: { color: ink, width: 0.5 },
      },
      { path: polygon([766, 24], [818, 24], [818, 76]), fill: volt },
      { path: polygon([24, 519], [76, 571], [24, 571]), fill: volt },
    ],
    logo: { x: 339.2, y: 56, width: 163.6 },
    text: {
      x: 101,
      y: 134,
      width: 640,
      centered: true,
      parts: [
        { part: 'heading', size: 34, line: 42 },
        { part: 'gap', height: 8 },
        { part: 'presented' },
        { part: 'gap', height: 4 },
        { part: 'name', size: 50, line: 60 },
        { part: 'gap', height: 6 },
        { part: 'rule' },
        { part: 'gap', height: 18 },
        { part: 'sentence' },
        { part: 'gap', height: 10 },
        { part: 'date' },
      ],
    },
    signatures: { x: 101, y: 468, width: 640, gap: 24 },
    check: 536,
  },
  contributor: {
    name: 'Contributor',
    group: 'Open source',
    heading: 'Certificate of contribution',
    usual: (project) =>
      `for open source contributions to ${project}, with the KEC IT Club at Kathmandu Engineering College.`,
    letters: 'OC',
    facts: ['Event', 'Date'],
    labels: { Event: 'Project' },
    paper: ink,
    ink: white,
    soft: white,
    accent: volt,
    art: [{ path: everything, fill: ink }, ...contributions],
    written: [
      {
        words: 'Certificate of contribution',
        voice: 'title',
        at: [430, 44, 372, 34],
        size: 26,
        fill: white,
        align: 'right',
      },
    ],
    logo: { x: 40, y: 32, width: 147.3, mark: volt, words: white },
    text: {
      x: 40,
      y: 232,
      width: 762,
      centered: false,
      parts: [
        { part: 'presented' },
        { part: 'name', size: 42, line: 48 },
        { part: 'gap', height: 6 },
        { part: 'sentence', width: 500 },
        { part: 'gap', height: 12 },
        { part: 'facts' },
      ],
    },
    signatures: { ...wide, y: 482 },
    check: 544,
  },
  demo: {
    name: 'Took part, project demo',
    group: 'Events',
    heading: 'Certificate of participation',
    usual: (event) => `for showing a project at ${event}, ${club}`,
    letters: 'PD',
    facts: ['Date'],
    paper: white,
    soft,
    art: [
      { path: box(0, 0, 270, 595), fill: volt },
      { path: placed(mark, -137, -32, 407.3 / 71.56), fill: ink },
    ],
    written: [{ words: 'DEMO', voice: 'title', at: [22, 484, 240, 84], size: 84, fill: ink }],
    logo: { x: 310, y: 40, width: 152.7 },
    text: {
      x: 310,
      y: 134,
      width: 492,
      centered: false,
      parts: [
        { part: 'heading', size: 30, line: 38 },
        { part: 'gap', height: 8 },
        { part: 'presented' },
        { part: 'name', size: 44, line: 54 },
        { part: 'gap', height: 8 },
        { part: 'sentence' },
        { part: 'gap', height: 22 },
        { part: 'facts' },
      ],
    },
    signatures: { x: 310, y: 482, width: 492, gap: 18 },
    check: 544,
  },
  first: place(
    '1st',
    volt,
    290,
    (event) => `for building the winning project at ${event}, ${club}`,
  ),
  second: place('2nd', ember, 344, (event) => `for finishing second in ${event}, ${club}`),
  third: place('3rd', white, 344, (event) => `for finishing third in ${event}, ${club}`),
  flag: {
    name: 'Capture the Flag',
    group: 'Dristi',
    heading: 'Certificate of participation',
    usual: (event) => `for taking part in ${event}, ${club}`,
    letters: 'CF',
    facts: [],
    paper: ink,
    ink: white,
    soft: white,
    accent: volt,
    art: [{ path: everything, fill: ink }, ...board],
    written: [
      {
        words: ({ id }) => `KEC{${id}}`,
        voice: 'code',
        at: [534, 372, 256, 32],
        size: 13,
        fill: volt,
        align: 'center',
      },
      { words: fine, voice: 'code', at: [40, 566, 762, 13], size: 9, fill: white, unread: true },
    ],
    logo: { x: 40, y: 36, width: 147.3, mark: volt, words: white },
    text: {
      x: 40,
      y: 112,
      width: 446,
      centered: false,
      parts: [
        { part: 'heading', size: 28, line: 36 },
        { part: 'gap', height: 10 },
        { part: 'command', words: '$ whoami' },
        { part: 'name', size: 42, line: 50 },
        { part: 'gap', height: 6 },
        { part: 'sentence' },
        { part: 'gap', height: 14 },
        { part: 'command', words: '$ date' },
        { part: 'date' },
      ],
    },
    signatures: wide,
    check: 546,
  },
  terminal: {
    name: 'Course finished',
    group: 'Workshops',
    heading: 'Certificate of completion',
    usual: () => 'for finishing this course of the KEC IT Club at Kathmandu Engineering College.',
    letters: 'WS',
    facts: [],
    paper: ink,
    ink: white,
    soft: white,
    art: [
      { path: everything, fill: ink },
      { path: box(40, 104, 762, 326), fill: soft },
      { path: box(40, 104, 762, 30), fill: volt },
      { path: [56, 73, 90].flatMap((x) => box(x, 114.5, 9, 9)), fill: ink },
    ],
    written: [
      {
        words: 'Certificate of completion',
        voice: 'title',
        at: [422, 41, 380, 32],
        size: 24,
        fill: white,
        align: 'right',
      },
    ],
    logo: { x: 40, y: 32, width: 136.4, mark: volt, words: white },
    text: {
      x: 68,
      y: 154,
      width: 706,
      end: 418,
      centered: false,
      parts: [
        { part: 'command', words: '$ whoami' },
        { part: 'name', size: 40, line: 46 },
        { part: 'gap', height: 12 },
        { part: 'command', words: '$ cat course.txt' },
        { part: 'gap', height: 2 },
        { part: 'event', size: 22, line: 30 },
        { part: 'sentence' },
        { part: 'gap', height: 14 },
        { part: 'command', words: '$ date' },
        { part: 'date' },
      ],
    },
    signatures: wide,
    check: 546,
  },
  classic: classic('took part', 'participation', 'for taking part in', 'EV'),
  instructor: classic('instructor', 'appreciation', 'for teaching at', 'AP'),
  committee: classic('committee', 'achievement', 'for serving the KEC IT Club in', 'CM'),
  speaker: {
    name: 'Speaker or helper',
    group: 'Events',
    heading: 'Certificate of appreciation',
    usual: (event) => `for giving time and help at ${event}, ${club}`,
    letters: 'AP',
    facts: [],
    paper: white,
    soft,
    art: [
      { path: placed(half, 40, 150), fill: ink },
      { path: polygon([638, 302], [662, 302], [700, 150], [676, 150]), fill: volt },
      { path: placed(half, 802, 302, 1, 180), fill: ink },
    ],
    logo: { x: 347.3, y: 36, width: 147.3 },
    text: {
      x: 211,
      y: 122,
      width: 420,
      centered: true,
      parts: [
        { part: 'heading', size: 28, line: 36 },
        { part: 'gap', height: 8 },
        { part: 'presented' },
        { part: 'name', size: 40, line: 48 },
        { part: 'gap', height: 10 },
        { part: 'sentence' },
        { part: 'gap', height: 18 },
        { part: 'date' },
      ],
    },
    signatures: wide,
    check: 546,
  },
  award: {
    name: 'Award',
    group: 'Events',
    heading: 'Certificate of achievement',
    usual: (event) => `for good work at ${event}, ${club}`,
    letters: 'AW',
    facts: ['Event', 'Date'],
    paper: white,
    soft,
    art: [],
    logo: { x: 654.7, y: 36, width: 147.3 },
    text: {
      x: 40,
      y: 28,
      width: 762,
      centered: false,
      parts: [
        { part: 'heading', size: 84, line: 88, words: 'Certificate' },
        { part: 'heading', size: 34, line: 40, words: 'of achievement' },
        { part: 'gap', height: 26 },
        { part: 'presented' },
        { part: 'gap', height: 6 },
        { part: 'name', size: 42, line: 50, marker: true },
        { part: 'gap', height: 14 },
        { part: 'sentence', width: 480 },
        { part: 'gap', height: 18 },
        { part: 'facts' },
      ],
    },
    signatures: wide,
    check: 546,
  },
  circuit: {
    name: 'Course finished, white',
    group: 'Workshops',
    heading: 'Certificate of completion',
    usual: (event) => `for finishing ${event}, ${club}`,
    letters: 'WS',
    facts: ['Date', 'Length'],
    paper: white,
    soft,
    art: circuit,
    logo: { x: 40, y: 36, width: 147.3 },
    text: {
      x: 40,
      y: 122,
      width: 480,
      centered: false,
      parts: [
        { part: 'heading', size: 30, line: 38 },
        { part: 'gap', height: 8 },
        { part: 'presented' },
        { part: 'name', size: 44, line: 52 },
        { part: 'gap', height: 8 },
        { part: 'sentence' },
        { part: 'gap', height: 20 },
        { part: 'facts' },
      ],
    },
    signatures: wide,
    check: 546,
  },
  ticket: {
    name: 'Ticket',
    group: 'Events',
    heading: 'Certificate of participation',
    usual: () => 'who took a seat, asked questions and stayed until the end.',
    letters: 'EV',
    facts: [],
    paper: white,
    soft,
    art: [{ path: everything, fill: ink }, ...tickets],
    written: [
      {
        words: ({ event }) => event,
        voice: 'title',
        at: [640, 62, 150, 130],
        size: 20,
        fill: ink,
      },
      { words: 'Date', voice: 'text', at: [640, 212, 150, 15], size: 11, fill: ink },
      { words: ({ day }) => day, voice: 'strong', at: [640, 229, 150, 38], size: 14, fill: ink },
      {
        words: ({ length }) => length && 'Length',
        voice: 'text',
        at: [640, 280, 150, 15],
        size: 11,
        fill: ink,
      },
      {
        words: ({ length }) => length,
        voice: 'strong',
        at: [640, 297, 150, 38],
        size: 14,
        fill: ink,
      },
    ],
    logo: { x: 62, y: 60, width: 147.3 },
    text: {
      x: 62,
      y: 158,
      width: 506,
      centered: false,
      parts: [
        { part: 'heading', size: 34, line: 42 },
        { part: 'gap', height: 8 },
        { part: 'presented', words: 'This ticket belongs to' },
        { part: 'name', size: 44, line: 52 },
        { part: 'gap', height: 8 },
        { part: 'sentence' },
      ],
    },
    signatures: { x: 62, y: 470, width: 506, gap: 18 },
    check: 532,
  },
} satisfies Record<string, Design>

export type DesignKey = keyof typeof designs
export const designKeys = Object.keys(designs) as [DesignKey, ...DesignKey[]]
export const groups = ['Workshops', 'Events', 'Open source', 'Dristi'] as const
export const isDesign = (key: string): key is DesignKey => Object.hasOwn(designs, key)
