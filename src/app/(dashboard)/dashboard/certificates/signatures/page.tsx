import type { Metadata } from 'next'
import Link from 'next/link'
import { Alert } from '@/components/alert'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { Icon } from '@/components/icon'
import { Table } from '@/components/table'
import { oneGroup } from '@/features/certificates/addresses'
import { approvals, signers } from '@/features/certificates/queries'
import { AddSignature, SignatureButtons } from '@/features/certificates/signature-dialogs'
import { adminOnly } from '@/lib/auth/staff'
import { formatDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Signatures' }
export const instant = false

export default staffPage(adminOnly, async () => {
  const [all, uses] = await Promise.all([signers(), approvals()])
  return (
    <>
      <PageHead title="Signatures" text="Only admins can open this page.">
        <AddSignature />
      </PageHead>
      <Alert title="Each approval works for one group">
        An admin types their password every time. Signatures cannot be seen, copied or downloaded
        here.
      </Alert>
      {all.length === 0 ? (
        <EmptyBox
          title="No signatures yet"
          text="Ask the person first. Then add a picture of their signature."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-6 tablet:grid-cols-2 desktop:grid-cols-3">
          {all.map(({ id, name, title }) => (
            <li
              key={id}
              className="grid grid-cols-1 content-start gap-4 border border-default bg-surface p-4"
            >
              <div className="grid h-24 place-content-center justify-items-center gap-2 bg-subtle">
                <Icon name="lock" />
                <p className="type-label-md text-muted">Hidden</p>
              </div>
              <div className="wrap-anywhere">
                <h2 className="type-label-lg">{name}</h2>
                <p className="type-body-sm text-muted">{title}</p>
              </div>
              <SignatureButtons id={id} name={name} />
            </li>
          ))}
        </ul>
      )}
      <section className="grid grid-cols-1 gap-4">
        <h2 className="type-heading-sm">Where they were used</h2>
        {uses.length === 0 ? (
          <p className="text-muted">Nowhere yet.</p>
        ) : (
          <Table
            caption="Where the signatures were used"
            columns={[
              { label: 'Date', cell: ({ at }) => formatDay(at), nowrap: true },
              {
                label: 'Group',
                strong: true,
                cell: ({ group }) => (
                  <Link href={oneGroup(group.id)} className="underline underline-offset-4">
                    {[group.title, group.label].filter(Boolean).join(', ')}
                  </Link>
                ),
              },
              { label: 'Approved by', cell: ({ by }) => by },
              { label: 'Certificates', align: 'end', cell: ({ amount }) => amount },
            ]}
            rows={uses}
            rowKey={({ at, group }) => `${group.id}-${at}`}
          />
        )}
      </section>
    </>
  )
})
