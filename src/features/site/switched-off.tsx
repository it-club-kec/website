import { Alert } from '@/components/alert'

/** Stands where a form was, when the club switched it off under Pages and links. */
export const SwitchedOff = ({ what }: { what: string }) => (
  <Alert title={`${what} is switched off for now`}>Please try again later.</Alert>
)
