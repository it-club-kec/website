'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/button'
import { RadioGroup } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { NotSaved, OtherWay, useStillHere } from './dialog-parts'
import { givePoints } from './points-actions'

type Way = 'give' | 'take'
type Asked = { team: { id: number; name: string }; way: Way }
type Typed = { way: Way; points: string; reason: string }

const answers = {
  saved: 'Saved',
  repeated: 'This was saved before. It counts once',
  undone:
    'Not counted: this line was saved before and then undone. Write it again if it should count',
  same_line: 'Not saved, the same line was there a moment ago',
}

/** One dialog for a whole list of teams. */
export function usePoints() {
  const [isOpen, setIsOpen] = useState(false)
  const [asked, setAsked] = useState<Asked>({ team: { id: 0, name: '' }, way: 'give' })
  // After a lost answer people open the dialog again and type the same. It is still the same request.
  const [requests] = useState(() => new Map<string, string>())
  const close = () => setIsOpen(false)
  return {
    dialog: (
      <Dialog open={isOpen} onClose={close} title={`Points for ${asked.team.name}`}>
        <PointsForm {...asked} requests={requests} onClose={close} />
      </Dialog>
    ),
    ask: (next: Asked) => {
      setAsked(next)
      setIsOpen(true)
    },
  }
}

/** The dialog makes this new each time it opens. */
function PointsForm({
  team,
  way,
  requests,
  onClose,
}: Asked & { requests: Map<string, string>; onClose: () => void }) {
  const [isTwice, setIsTwice] = useState(false)
  const again = useRef(false)
  const here = useStillHere()
  const say = useToast()

  async function send(typed: Typed) {
    const key = JSON.stringify([team.id, typed.way, typed.points, typed.reason])
    const requestId = requests.get(key) ?? crypto.randomUUID()
    requests.set(key, requestId)
    const isMeant = again.current
    again.current = false
    const answer = await givePoints({ ...typed, requestId, team: team.id, again: isMeant })
    if (!answer.ok) return answer
    if (answer.data !== 'same_line') requests.delete(key)
    return { ok: true as const, data: { ...typed, state: answer.data } }
  }

  return (
    <Form
      action={send}
      onDone={({ state, way, points }) => {
        if (state === 'same_line' && here.current) return setIsTwice(true)
        if (here.current) onClose()
        const what = `${amount(Number(points), 'point')} ${way === 'give' ? 'for' : 'less for'} ${team.name}`
        say({ message: `${answers[state]}: ${what}` })
      }}
      actions={
        <>
          <Button key="cancel" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {isTwice ? (
            <OtherWay key="again" onChoose={() => (again.current = true)}>
              Add it a second time
            </OtherWay>
          ) : (
            <SubmitButton key="save">Save the points</SubmitButton>
          )}
        </>
      }
    >
      <div
        onInput={() => {
          setIsTwice(false)
          again.current = false
        }}
        className="grid grid-cols-1 gap-6"
      >
        <RadioGroup
          label="What happens"
          name="way"
          options={[
            { value: 'give', label: 'Give points' },
            { value: 'take', label: 'Take points away' },
          ]}
          defaultValue={way}
        />
        <Field
          label="Points"
          name="points"
          type="number"
          inputMode="numeric"
          min={1}
          max={10_000}
          autoComplete="off"
          required
        />
        <Field
          label="Reason"
          name="reason"
          placeholder="Best demo"
          hint="Visitors can read this. Do not write the name of a person."
          maxLength={120}
          required
        />
      </div>
      {isTwice && (
        <NotSaved title="The same line was saved a moment ago">
          {team.name} got these points for this reason in the last 10 minutes. Nothing is added now.
          Add it a second time only if you mean it.
        </NotSaved>
      )}
    </Form>
  )
}

/** The button on the page of one team. */
export function PointsButton({
  team,
  main = false,
}: {
  team: { id: number; name: string }
  main?: boolean
}) {
  const { ask, dialog } = usePoints()
  return (
    <>
      <Button
        size="md"
        variant={main ? 'primary' : 'secondary'}
        onClick={() => ask({ team, way: 'give' })}
      >
        Give points
      </Button>
      {dialog}
    </>
  )
}
