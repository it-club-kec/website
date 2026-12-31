import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { oneFile, pictureAddress } from '@/features/certificates/addresses'
import { Facts } from '@/features/certificates/facts'
import { DownloadButton } from '@/features/certificates/files-dialog'
import { problemWords, statusWords } from '@/features/certificates/group'
import { CancelCertificate } from '@/features/certificates/group-buttons'
import { PaperPicture } from '@/features/certificates/paper-picture'
import { approvals, groupOr404, peopleOfGroup } from '@/features/certificates/queries'
import { SendOne } from '@/features/certificates/send-one'
import { formatDay } from '@/lib/time'
import { adminOnly, isAllowed } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'One certificate' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/[id]/[certificate]'>>(
  { right: 'certificates' },
  async ({ params, staff }) => {
    const { certificate } = await params
    const group = await groupOr404(params)
    const [people, [last]] = await Promise.all([peopleOfGroup(group.id), approvals(group.id)])
    const person = people.find(({ id }) => String(id) === certificate)
    if (!person) notFound()
    const { id, version, number, name, email, status } = person
    const isReal = status !== 'draft' && status !== 'cancelled'
    const facts: [string, string][] = [
      ['For', group.title],
      ['Date', formatDay(`${group.date}T12:00:00Z`)],
      ['Email', email ?? 'No email'],
      ['Status', statusWords[status]],
      ...(last && status !== 'draft' ? ([['Approved by', last.by]] as [string, string][]) : []),
    ]
    return (
      <>
        <PageHead title={number} text={`Given to ${name}`}>
          {isReal && isAllowed(staff, adminOnly) && (
            <DownloadButton
              group={group.id}
              href={oneFile(group.id, id, 'pdf')}
              label="Download PDF"
              title="Download this certificate?"
              text={`The finished PDF of ${name}.`}
            />
          )}
        </PageHead>
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <Box
            title="Certificate"
            side={
              isReal ? (
                <Badge tone="success">Real</Badge>
              ) : (
                <Badge tone="neutral">
                  {status === 'cancelled' ? 'Not valid' : 'Not made yet'}
                </Badge>
              )
            }
          >
            <PaperPicture
              src={pictureAddress({ group: group.id, person: id })}
              alt={`The certificate of ${name}`}
            />
            <p className="type-body-sm text-muted">
              Signatures are only in the finished PDF, never in this picture.
            </p>
          </Box>
          <div className="grid grid-cols-1 gap-6">
            <Box title="Details">
              <Facts facts={facts} />
              {problemWords[status] && (
                <p className="type-body-sm text-muted">{problemWords[status]}</p>
              )}
            </Box>
            {isReal && (
              <>
                {(email || isAllowed(staff, adminOnly)) && (
                  <Box title="Send again">
                    <SendOne
                      key={version}
                      id={id}
                      version={version}
                      email={email ?? ''}
                      canChange={isAllowed(staff, adminOnly)}
                    />
                  </Box>
                )}
                <Box title="Something wrong?">
                  <p className="text-muted">
                    Cancel it and the website will say this certificate is not valid. The ID is
                    never used again.
                  </p>
                  <CancelCertificate id={id} number={number} />
                </Box>
              </>
            )}
          </div>
        </div>
      </>
    )
  },
)
