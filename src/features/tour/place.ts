type Area = { left: number; top: number; right: number; bottom: number }

/** Between the frame and what it shows, between the frame and the box, and to the edge of the screen. */
const pad = 6
const gap = 12
const edge = 8
const widest = 384
const narrowest = 240
/** So much of what is explained stays in sight, also when the box needs the room. */
const least = 64

const within = (value: number, most: number) => Math.max(edge, Math.min(value, most))

/** All parts together, without what is scrolled out of sight in their own list. */
function areaOf(parts: Element[]): Area {
  const spots = parts.map((part) => part.getBoundingClientRect())
  const area = {
    left: Math.min(...spots.map(({ left }) => left)),
    top: Math.min(...spots.map(({ top }) => top)),
    right: Math.max(...spots.map(({ right }) => right)),
    bottom: Math.max(...spots.map(({ bottom }) => bottom)),
  }
  const list = parts[0]?.closest('nav')?.getBoundingClientRect()
  return {
    left: area.left - pad,
    top: Math.max(area.top, list?.top ?? -Infinity) - pad,
    right: area.right + pad,
    bottom: Math.min(area.bottom, list?.bottom ?? Infinity) + pad,
  }
}

export function scrollTo(parts: Element[]) {
  const [first] = parts
  if (!first) return
  const { top, bottom } = areaOf(parts)
  const isTall = bottom - top > innerHeight / 2
  parts.at(-1)?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  first.scrollIntoView({ block: isTall ? 'start' : 'nearest', behavior: 'instant' })
  // The menu stays where it is, everything else gets room for the frame.
  if (first.closest('header')) return
  const now = areaOf(parts)
  const under = isTall ? 0 : Math.max(0, now.bottom + edge - innerHeight)
  scrollBy({ top: Math.min(0, now.top - edge) + under, behavior: 'instant' })
}

/** Beside what is explained, below or above it. Without room for that the frame ends where the box starts, and only then the box scrolls. */
export function place(parts: Element[], frame: HTMLElement, box: HTMLElement) {
  const { clientWidth: width, clientHeight: height } = document.documentElement
  let area = areaOf(parts)

  const roomRight = width - edge - gap - area.right
  const beside = roomRight >= narrowest
  box.style.maxHeight = `${height - 2 * edge}px`
  box.style.width = `${Math.min(widest, beside ? roomRight : width - 2 * edge)}px`
  const { offsetWidth, offsetHeight } = box
  const lowest = height - offsetHeight - edge
  const left = within(area.left, width - offsetWidth - edge)

  let spot = [
    { fits: beside, left: area.right + gap, top: within(area.top, lowest) },
    { fits: area.bottom + gap <= lowest, left, top: area.bottom + gap },
    { fits: area.top - gap - offsetHeight >= edge, left, top: area.top - gap - offsetHeight },
    {
      fits: area.left - gap - offsetWidth >= edge,
      left: area.left - gap - offsetWidth,
      top: within(area.top, lowest),
    },
  ].find(({ fits }) => fits)

  let [start, end] = [edge / 2, height - edge / 2]
  if (!spot) {
    parts[0]?.scrollIntoView({ block: 'start', behavior: 'instant' })
    area = areaOf(parts)
    const top = Math.max(area.top, edge / 2)
    const bottom = Math.min(area.bottom, height - edge / 2)
    const above = Math.max(area.top, bottom - least) - gap - edge
    const below = height - Math.min(area.bottom, top + least) - gap - edge
    // The beginning of something long is worth more than its end.
    const goesUp = below < offsetHeight && above > below + least
    box.style.maxHeight = `${goesUp ? above : below}px`
    spot = { fits: true, left, top: goesUp ? edge : height - box.offsetHeight - edge }
    if (goesUp) start = spot.top + box.offsetHeight + gap
    else end = spot.top - gap
  }
  Object.assign(box.style, { left: `${spot.left}px`, top: `${spot.top}px` })

  const shown = {
    left: Math.max(area.left, edge / 2),
    top: Math.max(area.top, start),
    right: Math.min(area.right, width - edge / 2),
    bottom: Math.min(area.bottom, end),
  }
  Object.assign(frame.style, {
    left: `${shown.left}px`,
    top: `${shown.top}px`,
    width: `${Math.max(0, shown.right - shown.left)}px`,
    height: `${Math.max(0, shown.bottom - shown.top)}px`,
  })
}
