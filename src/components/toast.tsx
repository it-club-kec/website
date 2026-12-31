'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { cx } from '@/lib/cx'
import { Icon } from './icon'

export type Toast = {
  message: string
  action?: { label: string; onPress: () => void }
  /** The yak. With it, the message is larger and in the middle, like "Messages" in Figma. */
  art?: ReactNode
}

const closing = 170
const mostAtOnce = 3
const press =
  'shrink-0 underline-offset-4 outline-current hover:underline active:opacity-64 touch-target'
/** Long enough to read twice, and longer when there is something to press. */
const readingTime = ({ message, action }: Toast) =>
  Math.max(action ? 10_000 : 6_000, message.length * 100)

const ToastContext = createContext<((toast: Toast) => void) | null>(null)

/**
 * `const say = useToast()`, then `say({ message: 'Link copied' })`.
 * An open dialog covers these messages, so show its errors inside the dialog.
 */
export function useToast() {
  const say = useContext(ToastContext)
  if (!say) throw new Error('useToast needs a ToastProvider above it.')
  return say
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<(Toast & { id: number })[]>([])
  const count = useRef(0)

  const say = useCallback((toast: Toast) => {
    const id = ++count.current
    setToasts((shown) => [...shown.slice(1 - mostAtOnce), { ...toast, id }])
  }, [])
  const remove = useCallback(
    (id: number) => setToasts((shown) => shown.filter((toast) => toast.id !== id)),
    [],
  )

  return (
    <ToastContext value={say}>
      {children}
      <div
        role="status"
        aria-atomic={false}
        aria-label="Messages"
        className="pointer-events-none fixed inset-x-5 bottom-5 z-50 grid justify-items-end gap-2 tablet:right-10 tablet:bottom-10"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onGone={() => remove(toast.id)} />
        ))}
      </div>
    </ToastContext>
  )
}

function ToastCard({ toast, onGone }: { toast: Toast; onGone: () => void }) {
  const { message, action, art } = toast
  const [held, setHeld] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const left = useRef(readingTime(toast))
  const cameFrom = useRef<HTMLElement | null>(null)
  const gone = useRef(onGone)

  useEffect(() => {
    gone.current = onGone
  })

  useEffect(() => {
    if (held || leaving) return
    const start = Date.now()
    const timer = setTimeout(() => setLeaving(true), left.current)
    return () => {
      clearTimeout(timer)
      left.current = Math.max(left.current - (Date.now() - start), 2_000)
    }
  }, [held, leaving])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => gone.current(), closing)
    return () => clearTimeout(timer)
  }, [leaving])

  function close() {
    cameFrom.current?.focus()
    setLeaving(true)
  }

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={({ currentTarget }) =>
        setHeld(currentTarget.contains(document.activeElement))
      }
      onFocus={({ currentTarget, relatedTarget }) => {
        setHeld(true)
        if (relatedTarget instanceof HTMLElement && !currentTarget.contains(relatedTarget)) {
          cameFrom.current = relatedTarget
        }
      }}
      onBlur={({ currentTarget }) => setHeld(currentTarget.matches(':hover'))}
      className={cx(
        'pointer-events-auto flex items-center transition-[opacity,translate] starting:opacity-0 motion-safe:starting:-translate-y-4',
        art
          ? 'fixed inset-0 m-auto h-fit w-fit max-w-[calc(100%-2.5rem)] gap-6 border border-strong bg-surface py-6 pr-4 pl-6 text-default'
          : 'w-full gap-4 bg-inverse py-2 pr-2 pl-4 text-inverse shadow-raised tablet:w-100',
        leaving ? 'opacity-0 duration-close motion-safe:-translate-y-4' : 'duration-open',
      )}
    >
      {art}
      <p className={cx('min-w-0 flex-1', art ? 'type-heading-md' : 'type-body-md')}>{message}</p>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.onPress()
            close()
          }}
          className={`min-h-10 min-w-10 px-2 type-label-md ${press}`}
        >
          {action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className={`grid size-10 place-items-center ${press}`}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
