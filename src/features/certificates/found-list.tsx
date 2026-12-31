import Link from 'next/link'
import { Table } from '@/components/table'
import { formatDay } from '@/lib/time'
import { mostFound, statusWords } from './group'
import type { Found } from './queries'

/** The certificates of a person over all groups. */
export function FoundList({ found }: { found: Found[] }) {
  if (!found.length) return null
  return (
    <section className="grid grid-cols-1 gap-4">
      <h2 className="type-heading-sm">Certificates</h2>
      <Table
        caption="Certificates that match"
        columns={[
          { label: 'Certificate ID', cell: ({ number }) => number, nowrap: true },
          { label: 'Name', cell: ({ name }) => name, strong: true },
          { label: 'Email', cell: ({ email }) => email ?? 'No email', wide: true },
          {
            label: 'For',
            cell: ({ group }) => (
              <Link
                href={`/dashboard/certificates/${group.id}`}
                className="underline underline-offset-4"
              >
                {group.title}, {formatDay(`${group.date}T12:00:00Z`)}
              </Link>
            ),
          },
          { label: 'Status', align: 'end', cell: ({ status }) => statusWords[status] },
        ]}
        rows={found.slice(0, mostFound)}
        rowKey={({ id }) => id}
      />
      {found.length > mostFound && (
        <p className="type-body-sm text-muted">
          These are the first {mostFound}. Write more of the name to see fewer.
        </p>
      )}
    </section>
  )
}
