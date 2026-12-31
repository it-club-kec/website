import type { Route } from 'next'
import { ButtonLink } from '@/components/button'

export function CvLink({ id, name }: { id: number; name: string }) {
  return (
    <ButtonLink
      variant="secondary"
      size="md"
      href={`/api/joining/cv/${id}` as Route}
      download
      prefetch={false}
      aria-label={`Download the CV of ${name}`}
    >
      Download CV
    </ButtonLink>
  )
}
