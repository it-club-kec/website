'use client'

import { useOptimistic, useTransition } from 'react'
import { RadioGroup, Switch } from '@/components/choice'
import { useToast } from '@/components/toast'
import { setAiFor, setSwitch } from './setting-actions'
import { aiChoices, switches, type AiFor, type SwitchName } from './setting-words'

export function SwitchList({ on, aiFor }: { on: Record<SwitchName, boolean>; aiFor?: AiFor }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      {(Object.keys(switches) as SwitchName[]).map((name) => (
        <OneSwitch key={name} name={name} on={on[name]} />
      ))}
      {aiFor && <AiSwitch who={aiFor} />}
    </div>
  )
}

function AiSwitch({ who }: { who: AiFor }) {
  const say = useToast()
  const [shown, show] = useOptimistic(who)
  const [, start] = useTransition()
  const change = (next: AiFor) =>
    start(async () => {
      show(next)
      const answer = await setAiFor({ who: next })
      const label = aiChoices.find(({ value }) => value === next)!.label
      say({ message: answer.ok ? `AI tools: ${label}` : answer.message })
    })
  return (
    <RadioGroup
      className="pt-3"
      name="ai"
      label="Who may use AI tools in the dashboard"
      hint="Works at once. If you choose fewer people, the tools of everybody else are disconnected, and they have to connect again."
      options={aiChoices}
      value={shown}
      onChange={(next) => change(next as AiFor)}
    />
  )
}

function OneSwitch({ name, on }: { name: SwitchName; on: boolean }) {
  const say = useToast()
  const [shown, show] = useOptimistic(on)
  const [pending, start] = useTransition()
  const { label, off } = switches[name]

  const change = (next: boolean, canUndo = true) =>
    start(async () => {
      show(next)
      const answer = await setSwitch({ name, on: next })
      if (!answer.ok) return say({ message: answer.message })
      say({
        message: `${label}: ${next ? 'on' : 'off'}`,
        ...(canUndo && { action: { label: 'Undo', onPress: () => change(!next, false) } }),
      })
    })

  return (
    <Switch
      name={name}
      label={label}
      hint={`When it is off, ${off}`}
      checked={shown}
      onChange={(event) => !pending && change(event.target.checked)}
    />
  )
}
