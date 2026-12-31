import { markParts } from '@/components/layout/logo'
import motion from './first-opening.module.css'

/**
 * Runs before the first paint. The opening plays on Home, on the first visit of a day. Without scripts, or with
 * less motion, nobody sees it. The page is complete below it the whole time.
 */
function startOpening() {
  try {
    const today = new Date().toDateString()
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (location.pathname !== '/' || isCalm || localStorage.getItem('opened') === today) return
    localStorage.setItem('opened', today)
    document.documentElement.dataset.first = ''
  } catch {
    // No storage: then it would play every time, so it never does.
  }
}
export const openingScript = `(${startOpening.toString()})()`

const size = 'h-35 tablet:h-50'

export function FirstOpening() {
  return (
    <div aria-hidden="true" className={motion.first}>
      <svg viewBox="0 0 71.56 87.86" className={size}>
        <path d={markParts.wing} className={motion.wing} />
        <path d={markParts.corner} className={motion.corner} />
        <path d={markParts.stem} className={motion.stem} />
      </svg>
      <div className={motion.firstNeon}>
        <svg viewBox="0 0 71.56 87.86" className={size}>
          <path d={Object.values(markParts).join('')} />
        </svg>
      </div>
    </div>
  )
}
