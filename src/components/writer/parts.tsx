'use client'

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { cx } from '@/lib/cx'
import { Button, IconButton } from '../button'
import { Icon } from '../icon'
import type { IconName } from '../icon-names'
import { toAddress, type Kind } from './commands'
import type { MarkName } from './schema'

/** Keeps the cursor in the text while somebody presses a button for it. */
const keepCursor = {
  onPointerDown: (event: { preventDefault: () => void }) => event.preventDefault(),
}

// ------------------------------------------------------------------ what can be added

type Choice = { kind: Kind; label: string; sign?: string; more: string }
const choices: Choice[] = [
  { kind: 'heading', label: 'Heading', sign: '##', more: 'title step' },
  { kind: 'list', label: 'List', sign: '-', more: 'points bullets' },
  { kind: 'numbers', label: 'Numbered list', sign: '1.', more: 'ordered points' },
  { kind: 'image', label: 'Picture', more: 'image photo' },
  { kind: 'code', label: 'Code', sign: '```', more: 'terminal' },
  { kind: 'quote', label: 'Quote', sign: '>', more: 'said' },
  { kind: 'note', label: 'Note', more: 'tip warning info' },
  { kind: 'question', label: 'Question', more: 'faq answer' },
]
/** What fits the letters after the "/". */
export function choicesFor(query: string, steps: boolean) {
  const wanted = query.trim().toLowerCase()
  return choices
    .map((one) => (steps && one.kind === 'heading' ? { ...one, label: 'Step' } : one))
    .filter(
      ({ label, more }) =>
        `${label} ${more}`
          .toLowerCase()
          .split(' ')
          .some((word) => word.startsWith(wanted)) || label.toLowerCase().startsWith(wanted),
    )
}

const intoView = (option: HTMLElement | null) => option?.scrollIntoView({ block: 'nearest' })

/** The focus stays in the text, which names the chosen line with `aria-activedescendant`. */
export function AddList({
  id,
  options,
  active,
  onChoose,
  onActive,
}: {
  id: string
  options: Choice[]
  active: number
  onChoose: (kind: Kind) => void
  onActive: (index: number) => void
}) {
  return (
    <div
      role="listbox"
      id={id}
      aria-label="Add something"
      className="w-70 max-w-full overflow-y-auto border border-default bg-surface py-2 shadow-raised"
    >
      {options.map(({ kind, label, sign }, index) => (
        <div
          key={kind}
          id={`${id}-${kind}`}
          role="option"
          aria-selected={index === active}
          ref={index === active ? intoView : undefined}
          {...keepCursor}
          onPointerMove={() => index !== active && onActive(index)}
          onClick={() => onChoose(kind)}
          className="flex min-h-10 cursor-pointer items-center justify-between gap-4 px-4 type-label-md aria-selected:bg-brand aria-selected:text-on-brand"
        >
          {label}
          {sign && (
            <span aria-hidden className={cx('type-code', index !== active && 'text-muted')}>
              {sign}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ the look of words

export type Tools = {
  marks: Record<MarkName, boolean>
  isInText: boolean
  onMark: (name: 'bold' | 'italic' | 'mono') => void
  onLink: () => void
}

function Tool({
  label,
  isOn,
  className,
  children,
  ...rest
}: {
  label: string
  isOn?: boolean
  disabled?: boolean
  className?: string
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isOn}
      {...keepCursor}
      {...rest}
      className={cx(
        'grid h-11 min-w-9 place-items-center px-1 type-label-md tablet:min-w-11 tablet:px-2 hover:bg-quiet-hover active:bg-quiet-pressed disabled:text-disabled aria-pressed:bg-brand aria-pressed:text-on-brand',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Bold, italic, code and link. The arrow keys go from one to the next. */
export function Toolbar({
  tools: { marks, isInText, onMark, onLink },
  label,
  before,
  after,
  ref,
  onLeave,
}: {
  tools: Tools
  label: string
  before?: ReactNode
  after?: ReactNode
  ref?: Ref<HTMLDivElement>
  onLeave?: () => void
}) {
  function go(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') return onLeave?.()
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!by) return
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('button:enabled')]
    const next = all.indexOf(document.activeElement as HTMLElement) + by
    all[(next + all.length) % all.length]?.focus()
    event.preventDefault()
  }
  const off = !isInText
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={label}
      onKeyDown={go}
      className="flex w-fit max-w-full flex-wrap border border-default bg-surface shadow-raised"
    >
      {before}
      <Tool
        label="Bold"
        isOn={marks.bold}
        disabled={off}
        onClick={() => onMark('bold')}
        className="font-bold"
      >
        B
      </Tool>
      <Tool
        label="Italic"
        isOn={marks.italic}
        disabled={off}
        onClick={() => onMark('italic')}
        className="italic"
      >
        I
      </Tool>
      <Tool label="Code" isOn={marks.mono} disabled={off} onClick={() => onMark('mono')}>
        &lt;/&gt;
      </Tool>
      <Tool label="Link these words" isOn={marks.link} disabled={off} onClick={onLink}>
        <span aria-hidden>Link</span>
      </Tool>
      {after}
    </div>
  )
}

export function ToolIcon({
  label,
  icon,
  onClick,
}: {
  label: string
  icon: IconName
  onClick: () => void
}) {
  return (
    <Tool label={label} onClick={onClick}>
      <Icon name={icon} />
    </Tool>
  )
}

/** Asks for the address of a link. It stands in a form that must not hear of it. */
export function LinkBox({
  href,
  onSave,
  onRemove,
  onClose,
}: {
  href: string
  onSave: (address: string) => void
  onRemove: () => void
  onClose: () => void
}) {
  const id = useId()
  const [typed, setTyped] = useState(href)
  const [isWrong, setIsWrong] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.select(), [])
  const save = () => {
    const address = toAddress(typed)
    if (address) return onSave(address)
    setIsWrong(true)
    input.current?.focus()
  }
  return (
    <div
      role="group"
      aria-label="Link"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
        if (event.key !== 'Enter' || event.target !== input.current) return
        event.preventDefault()
        save()
      }}
      className="grid w-80 max-w-full gap-2 border border-default bg-surface p-3 shadow-raised"
    >
      <label htmlFor={id} className="type-label-md">
        Address
      </label>
      <input
        ref={input}
        id={id}
        form="none"
        type="text"
        inputMode="url"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="https://"
        value={typed}
        maxLength={500}
        aria-invalid={isWrong || undefined}
        aria-describedby={isWrong ? `${id}-help` : undefined}
        onChange={(event) => {
          setTyped(event.target.value)
          setIsWrong(false)
        }}
        className="min-h-11 w-full border border-control bg-surface px-3 type-body-md"
      />
      {isWrong && (
        <p id={`${id}-help`} role="alert" className="type-body-sm text-danger">
          Write the whole address, like https://example.com.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="md" onClick={save}>
          Save link
        </Button>
        {href && (
          <Button size="md" variant="secondary" onClick={onRemove}>
            Remove
          </Button>
        )}
        <IconButton size="md" variant="ghost" icon="close" label="Close" onClick={onClose} />
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Write or Markdown

export function ModeSwitch({
  isMarkdown,
  onChange,
}: {
  isMarkdown: boolean
  onChange: (isMarkdown: boolean) => void
}) {
  const name = useId()
  return (
    <div
      role="radiogroup"
      aria-label="How you write"
      className="inline-flex max-w-full flex-wrap border border-default bg-surface"
    >
      {[false, true].map((one) => (
        <label
          key={String(one)}
          className="inline-flex min-h-11 min-w-0 cursor-pointer items-center px-4 type-label-md wrap-anywhere hover:bg-quiet-hover has-checked:bg-brand has-checked:text-on-brand has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus) forced-colors:has-checked:bg-[SelectedItem]! forced-colors:has-checked:text-[SelectedItemText]!"
        >
          <input
            type="radio"
            form="none"
            name={name}
            checked={isMarkdown === one}
            onChange={() => onChange(one)}
            className="sr-only"
          />
          {one ? 'Markdown' : 'Write'}
        </label>
      ))}
    </div>
  )
}
