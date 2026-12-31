import { Icon } from '@/components/icon'

/** One line of "Before you publish". Without `done` it is advice, or it is missing. */
export function Check({ done = false, children }: { done?: boolean; children: string }) {
  return (
    <li className={done ? 'flex gap-2' : 'flex gap-2 text-muted'}>
      <Icon name={done ? 'check-circle-fill' : 'error'} />
      <span>
        {children}
        <span className="sr-only">{done ? ', done' : ', not yet'}</span>
      </span>
    </li>
  )
}
