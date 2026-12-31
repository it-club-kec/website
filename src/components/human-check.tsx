'use client'

import { useContext, useEffect, useRef, useState } from 'react'
import { cx } from '@/lib/cx'
import { turnstileSiteKey } from '@/lib/public-env'
import { FormContext } from './form-context'

type Turnstile = {
  render: (
    box: HTMLElement,
    options: {
      sitekey: string
      theme: 'light' | 'dark'
      size: 'flexible' | 'compact'
      appearance: 'interaction-only'
      'response-field': false
      callback: (token: string) => void
      'expired-callback': () => void
      'before-interactive-callback': () => void
      'after-interactive-callback': () => void
      'error-callback': () => boolean
      'timeout-callback': () => void
    },
  ) => string
  reset: (id: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

const address = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading: Promise<void> | undefined

function load() {
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = address
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      loading = undefined
      script.remove()
      reject(new Error('Turnstile did not load'))
    }
    document.head.append(script)
  })
  return loading
}

/** Cloudflare Turnstile. Put it inside a public `Form`, above the button. */
export function HumanCheck() {
  return turnstileSiteKey ? <Check siteKey={turnstileSiteKey} /> : null
}

/** Longer than anyone needs to tick the box, but a form must never wait forever. */
const patience = 60_000

function Check({ siteKey }: { siteKey: string }) {
  const box = useRef<HTMLDivElement>(null)
  const { humanRef } = useContext(FormContext) ?? { humanRef: null }
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    const element = box.current
    const form = element?.closest('form')
    if (!element || !form || !humanRef) return

    let id: string | undefined
    let token: string | undefined
    let gone = false
    let waiting: ((token?: string) => void)[] = []

    const answer = (next?: string) => {
      token = next
      for (const give of waiting) give(next)
      waiting = []
    }

    async function start() {
      if (id || gone) return
      try {
        await load()
      } catch {
        return answer()
      }
      if (id || gone || !element || !window.turnstile) return
      id = window.turnstile.render(element, {
        sitekey: siteKey,
        theme: getComputedStyle(element).colorScheme === 'dark' ? 'dark' : 'light',
        size: element.clientWidth < 300 ? 'compact' : 'flexible',
        appearance: 'interaction-only',
        'response-field': false,
        callback: answer,
        'expired-callback': () => {
          token = undefined
        },
        'before-interactive-callback': () => setAsking(true),
        'after-interactive-callback': () => setAsking(false),
        'error-callback': () => {
          answer()
          return true
        },
        'timeout-callback': () => answer(),
      })
    }

    humanRef.current = {
      take: () =>
        new Promise((resolve) => {
          if (token) return resolve(token)
          waiting.push(resolve)
          setTimeout(resolve, patience)
          void start()
        }),
      reset: () => {
        token = undefined
        if (id) window.turnstile?.reset(id)
      },
    }

    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      seen.disconnect()
      void start()
    })
    seen.observe(form)
    form.addEventListener('focusin', start, { once: true })

    return () => {
      gone = true
      seen.disconnect()
      form.removeEventListener('focusin', start)
      answer()
      if (id) window.turnstile?.remove(id)
      humanRef.current = null
    }
  }, [humanRef, siteKey])

  // Out of the grid while there is nothing to see, so it leaves no gap above the button.
  return <div ref={box} className={cx('col-span-full', !asking && 'absolute inset-x-0')} />
}
