'use client'

import { Button } from '@/components/button'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import { disconnectTool } from './actions'

export function DisconnectButton({ id, name }: { id: string; name: string }) {
  const say = useToast()
  const { run, pending } = useAction(
    disconnectTool,
    () => say({ message: `${name} is disconnected` }),
    ({ message }) => say({ message }),
  )
  return (
    <Button
      size="md"
      variant="secondary"
      loading={pending}
      aria-label={`Disconnect ${name}`}
      onClick={() => run({ id })}
    >
      Disconnect
    </Button>
  )
}
