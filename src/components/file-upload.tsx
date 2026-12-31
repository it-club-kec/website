'use client'

import { useEffect, useRef, useState, type DragEvent } from 'react'
import { cx } from '@/lib/cx'
import type { FieldBasics } from './field'
import { useField } from './form-context'
import { Icon } from './icon'

const size = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`

const fits = (file: File, accept: string) =>
  accept.split(',').some((part) => {
    const kind = part.trim().toLowerCase()
    if (kind.startsWith('.')) return file.name.toLowerCase().endsWith(kind)
    return kind.endsWith('/*')
      ? file.type.startsWith(kind.slice(0, -1))
      : !kind || file.type === kind
  })

/**
 * Chooses or drops one file and hands it to `onFile`. It does not upload.
 * `status` is what you know about the upload, such as "uploading" or "uploaded".
 */
export function FileUpload({
  label,
  name,
  hint,
  error,
  required,
  className,
  accept = '',
  maxMegabytes = 10,
  status,
  disabled,
  onFile,
  onFiles,
}: FieldBasics & {
  accept?: string
  maxMegabytes?: number
  status?: 'uploading' | 'uploaded'
  disabled?: boolean
  onFile?: (file: File | null) => void
  /** For many files at once, also of a wrong kind or size. The field is empty again after it. */
  onFiles?: (files: File[]) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [refused, setRefused] = useState<{ title: string; fix: string } | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { id, help, aria } = useField({ name, hint, error })
  const helpId = `${id}-help`

  function choose(next: File | null) {
    const problem = !next
      ? null
      : !fits(next, accept)
        ? { title: 'We cannot use this kind of file', fix: hint ?? 'Choose another file' }
        : next.size > maxMegabytes * 1_000_000
          ? { title: 'This file is too large', fix: `Choose a file under ${maxMegabytes} MB` }
          : null
    input.current?.setCustomValidity(problem ? `${problem.title}. ${problem.fix}.` : '')
    setRefused(problem)
    setFile(problem ? null : next)
    onFile?.(problem ? null : next)
  }

  /** The browser is silent when code sets the files. `change` reaches our own input and the form. */
  function tell() {
    for (const type of ['input', 'change']) {
      input.current?.dispatchEvent(new Event(type, { bubbles: true }))
    }
  }

  // On a slow phone somebody chooses a file before this code has loaded, and nobody heard it.
  useEffect(() => {
    if (input.current?.files?.length) tell()
  }, [])

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (!input.current || disabled || event.dataTransfer.files.length === 0) return
    input.current.files = event.dataTransfer.files
    tell()
  }

  const wrong = refused?.fix ?? help.error
  const icon = wrong
    ? 'error-fill'
    : dragging
      ? 'download'
      : status === 'uploaded'
        ? 'check-circle-fill'
        : file
          ? 'article'
          : 'upload'
  const title = refused?.title ?? (dragging ? 'Drop it here' : (file?.name ?? label))
  const note = wrong ?? (file ? [size(file.size), status].filter(Boolean).join(', ') : hint)

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
      className={cx(
        'relative flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-center transition-[background-color,border-color] duration-hover has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus)',
        disabled
          ? 'border border-dashed border-default bg-disabled text-disabled'
          : 'cursor-pointer',
        !disabled &&
          (wrong
            ? 'border-2 border-dashed border-danger bg-surface'
            : dragging
              ? 'border-2 border-dashed border-focus bg-quiet-hover'
              : cx(
                  'border border-control bg-surface hover:border-strong active:bg-quiet-pressed',
                  !file && 'border-dashed',
                )),
        className,
      )}
    >
      <input
        ref={input}
        id={id}
        type="file"
        multiple={Boolean(onFiles)}
        name={name}
        accept={accept || undefined}
        required={required}
        disabled={disabled}
        aria-label={label}
        {...aria}
        aria-invalid={wrong ? true : undefined}
        aria-describedby={helpId}
        onChange={({ target }) => {
          const files = [...(target.files ?? [])]
          if (!onFiles) return choose(files[0] ?? null)
          target.value = ''
          if (files.length > 0) onFiles(files)
        }}
        className="sr-only"
      />
      <Icon
        name={icon}
        size="lg"
        className={wrong ? 'text-danger' : status === 'uploaded' ? 'text-success' : undefined}
      />
      <span id={helpId} aria-live="polite" className="grid w-full gap-2">
        <span className="type-label-lg wrap-anywhere">{title}</span>
        <span className={cx('type-body-sm', wrong ? 'text-danger' : !disabled && 'text-muted')}>
          {note}
        </span>
      </span>
    </label>
  )
}
