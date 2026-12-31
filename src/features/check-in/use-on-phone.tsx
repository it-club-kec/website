'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { QrCode } from '@/components/qr-code'
import type { QrPicture } from '@/lib/qr'

export function UseOnPhone({ picture }: { picture: QrPicture }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="md" onClick={() => setOpen(true)}>
        Use on a phone
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Use on a phone">
        <p>
          Scan this with the camera of your phone and log in there. You can use as many phones as
          you have doors.
        </p>
        <QrCode picture={picture} label="QR code of this page" className="w-full max-w-60" />
      </Dialog>
    </>
  )
}
