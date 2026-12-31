const longest = 1_300
/** A small yak beside a name stays still, because people work there. */
const smallest = 90

const inSight = (yak: Element) => {
  const { width, top, bottom } = yak.getBoundingClientRect()
  return width >= smallest && bottom > 0 && top < innerHeight
}
const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
const movesOf = (yak: SVGElement) => yak.dataset.moves!.split(' ')

/** Now and then one yak that is in sight blinks, moves an ear or waves. Pointing at one or a tap does it at once. */
export function startYaks() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let timer: ReturnType<typeof setTimeout>
  const moving = new Map<SVGElement, ReturnType<typeof setTimeout>>()
  const rest = () => 2_000 + Math.random() * 4_000

  function play(yak: SVGElement, moves: string[]) {
    const next = oneOf(moves)
    if (!next || calm.matches || moving.has(yak)) return
    yak.dataset.move = next
    const stop = () => {
      delete yak.dataset.move
      moving.delete(yak)
    }
    moving.set(yak, setTimeout(stop, longest))
  }

  function nowAndThen() {
    const yaks = document.hidden
      ? []
      : [...document.querySelectorAll<SVGElement>('svg[data-moves]')].filter(inSight)
    const yak = oneOf(yaks)
    if (yak && moving.size === 0) play(yak, movesOf(yak))
    // In a group somebody always moves a little, a yak alone rests longer.
    timer = setTimeout(nowAndThen, longest + rest() / Math.min(Math.max(yaks.length, 1), 3))
  }

  function touched({ clientX, clientY }: MouseEvent) {
    // A link or the button for the photo can lie over it.
    const yak = document
      .elementsFromPoint(clientX, clientY)
      .map((element) => element.closest<SVGElement>('svg[data-moves]'))
      .find(Boolean)
    if (!yak) return
    const moves = movesOf(yak)
    // A blink alone is easy to miss.
    play(yak, moves.length > 1 ? moves.filter((move) => move !== 'blink') : moves)
  }

  timer = setTimeout(nowAndThen, rest())
  document.addEventListener('pointerover', touched, { passive: true })
  document.addEventListener('click', touched)
  return () => {
    clearTimeout(timer)
    moving.forEach((stop) => clearTimeout(stop))
    document.removeEventListener('pointerover', touched)
    document.removeEventListener('click', touched)
  }
}
