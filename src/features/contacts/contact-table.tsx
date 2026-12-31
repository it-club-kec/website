import type { Route } from 'next'
import { TextLink } from '@/components/link'
import { Table } from '@/components/table'
import { interestWords, placeWords } from './contact'
import type { ListedContact } from './queries'

export function ContactTable({ people }: { people: ListedContact[] }) {
  return (
    <Table<ListedContact>
      caption="People on the list"
      rows={people}
      rowKey={({ id }) => id}
      columns={[
        {
          label: 'Name',
          strong: true,
          cell: (person) => (
            <span className="grid grid-cols-1 wrap-anywhere">
              <TextLink look="inline" href={`/dashboard/contacts/${person.id}` as Route}>
                {person.name}
              </TextLink>
              <span className="type-body-md tablet:hidden">{placeWords(person)}</span>
            </span>
          ),
        },
        {
          label: 'Email',
          wide: true,
          cell: ({ email }) => <span className="wrap-anywhere">{email}</span>,
        },
        { label: 'College and class', wide: true, cell: placeWords },
        {
          label: 'Interested in',
          align: 'end',
          cell: (person) => interestWords(person.interests),
        },
      ]}
    />
  )
}
