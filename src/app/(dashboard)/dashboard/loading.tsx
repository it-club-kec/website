import { Spinner } from '@/components/spinner'

export default function Loading() {
  return (
    <div role="status" className="m-auto flex items-center gap-2 type-body-md text-muted">
      <Spinner />
      Loading
    </div>
  )
}
