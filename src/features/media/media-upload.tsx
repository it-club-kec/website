'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useToast } from '@/components/toast'
import { UploadForm } from './upload-form'

/** The box on the Media page. It is empty again after each picture. */
export function MediaUpload() {
  const say = useToast()
  const { refresh } = useRouter()
  const [count, setCount] = useState(0)
  return (
    <UploadForm
      key={count}
      onDone={({ wasThere }) => {
        setCount(count + 1)
        if (!wasThere) say({ message: 'Uploaded' })
        refresh()
      }}
    />
  )
}
