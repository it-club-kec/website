import type { JoinRequest } from './staff'

export function PersonLine({ person }: { person: JoinRequest }) {
  return (
    <p className="type-body-sm text-muted">
      {person.about} {person.email}
      {person.phone && (
        <>
          {', '}
          <a
            href={`tel:+977${person.phone}`}
            className="whitespace-nowrap underline underline-offset-4 touch-target"
          >
            {person.phone}
          </a>
        </>
      )}
    </p>
  )
}
