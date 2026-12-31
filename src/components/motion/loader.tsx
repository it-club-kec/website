import { Yak } from '@/components/art/yak'
import { Mark } from '@/components/layout/logo'
import { cx } from '@/lib/cx'
import motion from './motion.module.css'

const words = ['Waking up', 'Nearly there', 'Ready']

/** For `loading.tsx`. No script: it waits 300 ms by itself and goes away the moment the page is ready. */
export function Loader() {
  return (
    <div
      role="status"
      data-theme="dark"
      className={cx(
        'fixed inset-0 z-50 grid place-items-center overflow-clip bg-canvas text-default',
        motion.loader,
      )}
    >
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="w-80">
        <div className="flex h-75 items-end justify-center overflow-clip">
          <Yak pose="happy" className={cx('w-60', motion.loaderYak)} />
        </div>
        <div className="h-1.5 bg-(--kec-border-default)">
          <div className={cx('h-full origin-left bg-brand', motion.loaderBar)} />
        </div>
        <div className="mt-5 flex items-center justify-between">
          <div className="h-(--kec-line-height-heading-xl) overflow-clip type-heading-xl motion-reduce:invisible">
            <div className={motion.loaderNumber}>
              {Array.from({ length: 11 }, (_, step) => (
                <div key={step}>{step * 10}%</div>
              ))}
            </div>
          </div>
          <div className="h-(--kec-line-height-body-lg) overflow-clip text-right type-body-lg text-muted">
            <div className={motion.loaderWords}>
              {words.map((word) => (
                <div key={word}>{word}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        className={cx(
          'absolute inset-x-0 bottom-0 grid h-[calc(100%+12vw)] place-items-center bg-brand pt-[12vw] [clip-path:polygon(0_12vw,100%_0,100%_100%,0_100%)]',
          motion.neon,
        )}
      >
        <Mark main="fill-neutral-900" accent="fill-neutral-900" className="h-35 tablet:h-50" />
      </div>
    </div>
  )
}
