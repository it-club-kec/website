'use client'

import { Button } from '@/components/button'
import { useToast } from '@/components/toast'
import { saveFile } from '@/lib/save-file'
import { useAction } from '@/lib/use-action'
import type { Area } from './activity'
import { activityFile, bringBack } from './activity-actions'

export function BringBack({
  table,
  id,
  title,
}: {
  table: Parameters<typeof bringBack>[0]['table']
  id: number
  title: string
}) {
  const say = useToast()
  const { run, pending } = useAction(
    bringBack,
    ({ isDraft }) => say({ message: isDraft ? 'It is back as a draft' : 'It is back in Media' }),
    ({ message }) => say({ message }),
  )
  return (
    <Button
      variant="secondary"
      size="md"
      disabled={pending}
      aria-label={`Bring back ${title}`}
      onClick={() => run({ table, id })}
    >
      Bring back
    </Button>
  )
}

export function DownloadActivity({ area, text }: { area?: Area; text: string }) {
  const say = useToast()
  const { run, pending } = useAction(
    activityFile,
    (file) => {
      saveFile(file.name, file.text)
      say({ message: file.isAll ? 'List downloaded' : 'The newest 10,000 lines are downloaded' })
    },
    ({ message }) => say({ message }),
  )
  return (
    <Button
      variant="secondary"
      size="md"
      disabled={pending}
      onClick={() => run({ ...(area && { area }), text })}
    >
      Download
    </Button>
  )
}
