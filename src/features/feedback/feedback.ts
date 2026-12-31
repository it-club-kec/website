import type { YakPose } from '@/components/art/yak'

/** From best to worst. `value` is what the database keeps. */
export const moods = [
  { value: 4, label: 'Loved it', pose: 'love' },
  { value: 3, label: 'Good', pose: 'happy' },
  { value: 2, label: 'Okay', pose: 'thinking' },
  { value: 1, label: 'Not for me', pose: 'sad' },
] as const satisfies { value: number; label: string; pose: YakPose }[]

export type Questions = { liked: string; better: string }
export const usualQuestions: Questions = {
  liked: 'What did you like?',
  better: 'What should we change?',
}

/** The database shows answers only in full groups of this size. */
export const groupSize = 5
/** Days after the end of an event. The database checks it. */
export const daysToAnswer = 30

export type Results = {
  /** Who was checked in. */
  came: number
  answered: number
  shown: number
  moods: Partial<Record<string, number>>
  liked: string[]
  better: string[]
  questions: Questions | null
  /** Null while the event is a draft or in the trash. */
  state: 'early' | 'open' | 'over' | null
  asked: boolean
}
