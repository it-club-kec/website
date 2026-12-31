import { useEffect, useState, type RefObject } from 'react'

const pointing = ['Hover me!', 'Psst, over here!', 'Want to see the real me?', 'Guess who I am!']
const touching = ['Tap me!', 'Psst, tap me!', 'Tap to see the real me!', 'Guess who I am!']

/** Milliseconds. One yak speaks at a time, with a pause between. */
const first = 2_500
const speaks = 3_200
const pause = 4_000
/** Then everybody has seen it, and it would only distract. */
const most = 6

type Yak = { card: RefObject<HTMLElement | null>; say: (words: string) => void }
const yaks = new Set<Yak>()
let timer: ReturnType<typeof setTimeout> | undefined
let said = 0
let last: Yak | undefined

const oneOf = <One>(list: One[]) => list[Math.floor(Math.random() * list.length)]

function isInView({ card }: Yak) {
  const box = card.current?.getBoundingClientRect()
  return box !== undefined && box.top >= 0 && box.bottom <= innerHeight
}

function speak() {
  const here = document.hidden ? [] : [...yaks].filter(isInView)
  const yak = oneOf(here.length > 1 ? here.filter((one) => one !== last) : here)
  if (yak) {
    said++
    last = yak
    yak.say(oneOf(matchMedia('(hover: hover)').matches ? pointing : touching)!)
    timer = setTimeout(() => {
      yak.say('')
      plan(pause)
    }, speaks)
  } else plan(pause)
}
function plan(wait: number) {
  clearTimeout(timer)
  timer = said < most && yaks.size > 0 ? setTimeout(speak, wait) : undefined
}

/** Somebody found a photo, so nobody has to say it any more. */
export function stopHints() {
  said = most
  clearTimeout(timer)
  for (const { say } of yaks) say('')
}

/** What this yak says right now, or nothing. Now and then one of them tells people about the photo. */
export function useHint(card: RefObject<HTMLElement | null>, isOn: boolean) {
  const [words, say] = useState('')
  useEffect(() => {
    if (!isOn) return
    const yak = { card, say }
    yaks.add(yak)
    if (yaks.size === 1) plan(first)
    return () => {
      yaks.delete(yak)
      if (yaks.size === 0) clearTimeout(timer)
    }
  }, [card, isOn])
  return words
}
