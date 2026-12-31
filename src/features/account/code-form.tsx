import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { finishSecondStep } from './actions'

export function CodeField() {
  return (
    <Field
      label="Code from your authenticator app"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="6 numbers"
      maxLength={9}
      required
    />
  )
}

export function CodeForm({ next }: { next: string }) {
  return (
    <Form action={finishSecondStep} extra={{ next }} submit="Go on" submitIcon="arrow-forward">
      <CodeField />
    </Form>
  )
}
