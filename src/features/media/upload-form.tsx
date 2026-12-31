'use client'

import { useEffect, useState } from 'react'
import { Field } from '@/components/field'
import { FileUpload } from '@/components/file-upload'
import { Form } from '@/components/form'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { uploadPicture } from './actions'
import type { Uploaded } from './picture'
import { shrink } from './shrink'

/** Chooses, describes and uploads one picture for the site. The questions come after the file. */
export function UploadForm({
  onDone,
  file: chosen,
}: {
  onDone: (picture: Uploaded) => void
  /** A picture that was pasted or dropped, so nobody has to choose it. */
  file?: File
}) {
  const say = useToast()
  const [file, setFile] = useState<File | null>(chosen ?? null)

  async function send({ alt }: { alt: string }): Promise<ActionResult<Uploaded>> {
    const small = file && (await shrink(file))
    if (small) return uploadPicture({ file: small, alt })
    return {
      ok: false,
      problem: 'invalid',
      message: 'Check the marked fields.',
      fields: { file: 'We cannot open this picture. Save it again or use another one.' },
    }
  }

  function done(picture: Uploaded) {
    onDone(picture)
    if (picture.wasThere) say({ message: `You uploaded this before. It says: “${picture.alt}”.` })
  }

  return (
    <Form action={send} onDone={done} submit={file ? 'Upload' : undefined}>
      {!chosen && (
        <FileUpload
          label="Drop a picture here or choose one"
          name="file"
          hint="JPEG, PNG or WebP, up to 20 MB"
          accept="image/jpeg,image/png,image/webp"
          maxMegabytes={20}
          required
          onFile={setFile}
        />
      )}
      {file && (
        <>
          <Glance file={file} />
          <Field
            label="What does it show?"
            name="alt"
            hint="For people who cannot see it, like “Six people build a robot”."
            maxLength={300}
            required
          />
        </>
      )}
    </Form>
  )
}

function Glance({ file }: { file: File }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    const address = URL.createObjectURL(file)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be given back again
    setSrc(address)
    return () => URL.revokeObjectURL(address)
  }, [file])
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className="max-h-48 max-w-full justify-self-center" /> : null
}
