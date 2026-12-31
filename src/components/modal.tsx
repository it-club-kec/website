'use client'

import {
  memo,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react'

/** Stays as it was while the dialog closes, because the page may have forgotten the row by then. */
const Content = memo(
  function Content({ children }: { open: boolean; children: ReactNode }) {
    return children
  },
  (_, next) => !next.open,
)

const discrete = 'transition-discrete duration-close open:duration-open'
const scrim =
  'backdrop:bg-scrim backdrop:opacity-0 backdrop:transition-[opacity,overlay,display] backdrop:transition-discrete backdrop:duration-close open:backdrop:opacity-100 open:backdrop:duration-open starting:open:backdrop:opacity-0'
const look = `overflow-y-auto overscroll-contain bg-raised text-default opacity-0 shadow-dialog open:opacity-100 starting:open:opacity-0 ${discrete} ${scrim}`

/**
 * What `Dialog` and `BottomSheet` share. The native dialog keeps focus inside and closes with Esc.
 * The content is new each time it opens, so nothing typed for one row is there for the next.
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  className,
  children,
}: {
  open: boolean
  onClose: () => void
  labelledBy: string
  className: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const touched = useRef(false)
  const [wasOpen, setWasOpen] = useState(false)
  const [timesOpened, setTimesOpened] = useState(0)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTimesOpened(timesOpened + 1)
  }

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const opener = document.activeElement
    touched.current = false
    dialog.showModal()
    return () => {
      dialog.close()
      // The browser gives focus back, except when two dialogs close in one press.
      queueMicrotask(() => {
        const now = document.activeElement
        const isLost = !now || now === document.body || now.closest('dialog:not([open])')
        const canTake = opener instanceof HTMLElement && !opener.closest('dialog:not([open])')
        if (isLost && canTake) opener.focus({ preventScroll: true })
      })
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(event: SyntheticEvent<HTMLDialogElement>) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onClose={({ currentTarget }: SyntheticEvent<HTMLDialogElement>) => {
        if (open && !currentTarget.open) onClose()
      }}
      onChange={() => {
        touched.current = true
      }}
      onPointerDown={({ target, currentTarget }: PointerEvent<HTMLDialogElement>) => {
        pressedOutside.current = target === currentTarget
      }}
      onClick={({ target, currentTarget }: MouseEvent<HTMLDialogElement>) => {
        const outside = target === currentTarget && pressedOutside.current
        if (outside && !touched.current) onClose()
      }}
      className={`${look} ${className}`}
    >
      {timesOpened > 0 && (
        <Content key={timesOpened} open={open}>
          {children}
        </Content>
      )}
    </dialog>
  )
}
