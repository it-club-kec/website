'use client'

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { tabLook, tabRow } from './tabs'

/** Tabs inside one page. When each tab should have its own address, use `Tabs`. */
export function TabPanels({
  label,
  tabs,
  className,
}: {
  label: string
  tabs: readonly { label: string; panel: ReactNode }[]
  className?: string
}) {
  const id = useId()
  const [current, setCurrent] = useState(0)
  const row = useRef<HTMLDivElement>(null)

  function move(event: KeyboardEvent) {
    const next = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setCurrent(next)
    row.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
  }

  return (
    <div className={className}>
      <div ref={row} role="tablist" aria-label={label} className={tabRow} onKeyDown={move}>
        {tabs.map((tab, index) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={index === current}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={index === current ? 0 : -1}
            onClick={() => setCurrent(index)}
            className={tabLook(index === current)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.label}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          tabIndex={0}
          hidden={index !== current}
          className="pt-6"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  )
}
