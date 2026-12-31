import { createContext, useContext, useId, type RefObject } from 'react'

/** Turnstile. `take` waits for a token, and each token works once. */
export type HumanChecker = { take: () => Promise<string | undefined>; reset: () => void }

export const FormContext = createContext<{
  errors: Record<string, string>
  pending: boolean
  humanRef: RefObject<HumanChecker | null>
} | null>(null)

/** What every field needs: an id, its error, and the links a screen reader and the form follow. */
export function useField({ name, hint, error }: { name: string; hint?: string; error?: string }) {
  const id = useId()
  const problem = useContext(FormContext)?.errors[name] ?? error
  const helpId = `${id}-help`
  return {
    id,
    help: { id: helpId, hint, error: problem },
    aria: {
      'data-field': name,
      'aria-invalid': problem ? true : undefined,
      'aria-describedby': problem || hint ? helpId : undefined,
    },
  }
}
