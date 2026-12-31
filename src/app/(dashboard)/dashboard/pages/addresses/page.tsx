import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { ListTools } from '@/components/dashboard/list-tools'
import { PageHead } from '@/components/dashboard/page-head'
import { Row, Rows } from '@/components/dashboard/row'
import { staffPage } from '@/components/dashboard/staff-page'
import { AddressForm, RemoveAddress } from '@/features/site/address-form'
import { oldAddresses } from '@/features/site/page-staff'
import { searchWords } from '@/lib/search-words'

export const metadata: Metadata = { title: 'Old addresses' }
export const instant = false

export default staffPage<PageProps<'/dashboard/pages/addresses'>>(
  { right: 'pages' },
  async ({ searchParams }) => {
    const query = await searchParams
    const page = /^\d{1,3}$/.test(String(query.page)) ? Number(query.page) : 0
    const words = searchWords(query.q)
    const { addresses, total, more } = await oldAddresses(page, words)
    return (
      <>
        <PageHead title="Old addresses" text="Links that people saved go on working." />
        <Box title="All of them">
          <p className="max-w-190 text-muted">
            When a page, event, guide, article or album gets a new address, the old one is kept here
            by itself.
          </p>
          <ListTools label="Old or new address" words={words} found={total}>
            <FocusKeeper label="Old addresses" className="grid grid-cols-1">
              {addresses.length > 0 ? (
                <Rows>
                  {addresses.map(({ id, from, to }) => (
                    <Row key={id} icon="link" title={from} text={`Leads to ${to}`}>
                      <RemoveAddress id={id} from={from} to={to} />
                    </Row>
                  ))}
                </Rows>
              ) : (
                <p>No old addresses.</p>
              )}
            </FocusKeeper>
            {more && (
              <ButtonLink
                href={
                  `/dashboard/pages/addresses?${new URLSearchParams({ ...(words && { q: words }), page: String(page + 1) })}` as Route
                }
                prefetch={false}
                variant="secondary"
                className="justify-self-start"
              >
                Show older
              </ButtonLink>
            )}
          </ListTools>
        </Box>
        <Box title="Add one">
          <AddressForm />
        </Box>
      </>
    )
  },
)
