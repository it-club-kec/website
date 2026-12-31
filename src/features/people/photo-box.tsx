import { Badge } from '@/components/badge'
import { Button } from '@/components/button'

/** The real photo of one person in their form. The dialog that changes it stands outside of the form. */
export function PhotoBox({
  name,
  src,
  isWaiting,
  onChange,
  onRemove,
}: {
  name: string
  src: string | null
  /** The person is new, so the photo is sent together with them. */
  isWaiting: boolean
  onChange: () => void
  onRemove: () => void
}) {
  const who = name || 'this person'
  return (
    <div role="group" aria-label="Real photo" className="grid grid-cols-1 content-start gap-2">
      <p className="type-label-md">Real photo, optional</p>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={`Photo of ${who}`}
          className="aspect-square w-full max-w-40 bg-volt-100 object-cover"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="md" icon="photo-camera" onClick={onChange}>
          {src ? 'Change the photo' : 'Add a real photo'}
        </Button>
        {src && (
          <Button variant="ghost" size="md" onClick={onRemove}>
            Remove photo
          </Button>
        )}
        {isWaiting && <Badge tone="warning">Not saved yet</Badge>}
      </div>
      <p className="type-body-sm text-muted">
        Only with their yes. The mascot stays, and visitors see the photo when they point at it or
        tap it.
      </p>
    </div>
  )
}
