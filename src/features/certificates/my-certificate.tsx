'use client'

import type { Route } from 'next'
import { useEffect, useState } from 'react'
import { Yak } from '@/components/art/yak'
import { Alert } from '@/components/alert'
import { Button, ButtonLink } from '@/components/button'
import { StateMessage } from '@/components/layout/state-message'
import { linkValues } from '@/lib/link-values'
import { useLinkKey, withLink } from '@/lib/private-link'
import { formatDay } from '@/lib/time'
import { certificateOfLink } from './public-actions'
import type { Checked } from './schema-public'

const look = withLink(certificateOfLink)

/** The private page behind the button in our email. */
export function MyCertificate() {
  return <Mine key={useLinkKey()} />
}

type State = { certificate: Checked } | { problem: string } | null

function Mine() {
  const [state, setState] = useState<State>(null)
  useEffect(() => {
    look({}).then(
      (answer) => setState(answer.ok ? { certificate: answer.data } : { problem: answer.message }),
      () =>
        setState({ problem: 'We could not reach the site. Check your internet and try again.' }),
    )
  }, [])

  if (!state) {
    return (
      <StateMessage
        size="page"
        title="Your certificate"
        text="One moment."
        art={<Yak pose="search" />}
      />
    )
  }
  if ('problem' in state) {
    return (
      <StateMessage
        size="page"
        title="We cannot show your certificate"
        text={state.problem}
        art={<Yak pose="expired" />}
        live="urgent"
      >
        <ButtonLink href="/contact">Write to us</ButtonLink>
      </StateMessage>
    )
  }
  const { number, name, event, date } = state.certificate
  return (
    <StateMessage
      size="page"
      title="This one is yours"
      text={`${name}, for ${event} on ${formatDay(`${date}T12:00:00Z`)}. Its number is ${number}. Download the PDF and keep it, because we delete our copy after one year.`}
      art={<Yak pose="proud" className="mx-auto w-[74%]" />}
      live="polite"
    >
      <Download number={number} />
      <ButtonLink href={`/certificates#${number}` as Route} variant="secondary">
        See what others see
      </ButtonLink>
    </StateMessage>
  )
}

function Download({ number }: { number: string }) {
  const [isBusy, setIsBusy] = useState(false)
  const [problem, setProblem] = useState('')
  async function load() {
    setIsBusy(true)
    setProblem('')
    try {
      const answer = await fetch('/api/certificates/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(linkValues(location.hash)),
      })
      if (!answer.ok) throw new Error()
      const address = URL.createObjectURL(await answer.blob())
      const link = Object.assign(document.createElement('a'), {
        href: address,
        download: `certificate-${number}.pdf`,
      })
      link.click()
      setTimeout(() => URL.revokeObjectURL(address), 60_000)
    } catch {
      setProblem('The PDF did not come. Try again in a minute.')
    }
    setIsBusy(false)
  }
  return (
    <>
      {problem && <Alert tone="danger" title={problem} live className="w-full text-start" />}
      <Button loading={isBusy} onClick={load} icon="download">
        Download the PDF
      </Button>
    </>
  )
}
