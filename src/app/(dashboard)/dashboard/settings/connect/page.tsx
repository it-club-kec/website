import type { Metadata } from 'next'
import { Alert } from '@/components/alert'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { DashboardMessage } from '@/components/dashboard/message'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { readAsked, wayBack } from '@/features/ai/asked'
import { ConnectForm } from '@/features/ai/connect-form'
import { clientById } from '@/lib/ai/clients'
import { askForSecondStep } from '@/lib/auth/enter'
import { everyRight } from '@/lib/auth/rights'
import { anyStaff } from '@/lib/auth/staff'
import { aiAddress, aiIsOn } from '@/lib/db/ai'

export const metadata: Metadata = { title: 'Connect an AI tool' }
export const instant = false

type Props = PageProps<'/dashboard/settings/connect'>

/** An AI tool opens this page. Nothing it sends is shown, only our own words about the tools we know. */
export default staffPage<Props>(anyStaff, async ({ staff, searchParams }) => {
  if (!(await aiIsOn(staff.role))) {
    return <NotNow title="AI tools are switched off" text="An admin can switch them on." />
  }
  const query = await searchParams
  const asked = readAsked(query)
  const client = clientById(query.client_id)
  if (!asked || !client) {
    return (
      <NotNow
        title="This tool cannot connect"
        text="Its answer would go to an address that we do not know, or a part of its request is missing. Start again in the AI tool."
      />
    )
  }
  await askForSecondStep(staff)
  const { name, place, isKnown } = client
  return (
    <>
      <PageHead
        title={`Connect ${name}`}
        text={`With your yes, ${name} works in this dashboard as you, ${staff.name}.`}
      />
      <Box title="Is this right?" className="max-w-160">
        <Alert tone="warning" title="Did you just add this address yourself?">
          <span className="block wrap-anywhere">{aiAddress}</span>
          If you were adding another server, or somebody sent you a link, choose No.
        </Alert>
        <ul className="grid list-disc gap-1 pl-5">
          <li>
            {isKnown
              ? `The answer goes to ${place}.`
              : `The tool chose its name itself. The answer goes to ${place}.`}
          </li>
          <li>
            You may see an address or a code after this. Never send it to anybody, also not to us.
          </li>
          <li>It can never do more than you, and only what you tick here.</li>
          <li>It gets no names, emails or messages of students.</li>
          <li>It cannot sign, approve certificates, or change accounts and passwords.</li>
          <li>It stops after four weeks, or after one week without use. Then you connect again.</li>
          <li>You can disconnect it in Settings at any time.</li>
        </ul>
        <ConnectForm
          asked={asked}
          name={name}
          rights={everyRight.filter((right) => staff.rights.includes(right))}
          no={wayBack(asked, { error: 'access_denied' })}
        />
      </Box>
    </>
  )
})

function NotNow(words: { title: string; text: string }) {
  return (
    <DashboardMessage {...words} art={<Yak pose="locked" />}>
      <ButtonLink href="/dashboard/settings">Go to Settings</ButtonLink>
    </DashboardMessage>
  )
}
