import { Table } from '@/components/table'
import { formatDay } from '@/lib/time'
import type { WaitingPerson } from './staff'

const state = (told: boolean) => (told ? 'Told' : 'Waiting')

export function WaitingTable({ people }: { people: WaitingPerson[] }) {
  return (
    <>
      <ul className="border border-default bg-surface tablet:hidden">
        {people.map(({ email, askedAt, told }) => (
          <li
            key={email}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-default px-4 py-3 last:border-b-0"
          >
            <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
              <p className="type-label-lg">{email}</p>
              <p className="type-body-sm text-muted">{formatDay(askedAt)}</p>
            </div>
            <p>{state(told)}</p>
          </li>
        ))}
      </ul>
      <Table
        caption="Waiting list"
        className="max-tablet:hidden"
        rows={people}
        rowKey={({ email }) => email}
        columns={[
          { label: 'No.', cell: ({ number }) => number, nowrap: true },
          { label: 'Email', cell: ({ email }) => email, strong: true },
          {
            label: 'Asked on',
            cell: ({ askedAt }) => formatDay(askedAt),
            nowrap: true,
          },
          { label: 'Status', cell: ({ told }) => state(told), align: 'end' },
        ]}
      />
    </>
  )
}
