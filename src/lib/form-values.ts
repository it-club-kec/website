export type FormValues = Record<string, string | string[] | boolean>

const missingWhenEmpty = ['number', 'date', 'time', 'datetime-local']

/**
 * A lone checkbox is true or false, checkboxes with a value are a list, and the rest is text.
 * An empty number, date or time is left out, so `.optional()` works on the server.
 * Files are left out too, because they are uploaded on their own and the form sends only their ID.
 */
export function formValues(form: HTMLFormElement): FormValues {
  const data = new FormData(form)
  const values: FormValues = {}
  for (const [name, value] of data) if (typeof value === 'string') values[name] = value
  for (const input of form.querySelectorAll<HTMLInputElement>('input[name]:enabled')) {
    if (input.type === 'checkbox') {
      values[input.name] = input.hasAttribute('value')
        ? data.getAll(input.name).map(String)
        : input.checked
    }
    if (missingWhenEmpty.includes(input.type) && !input.value) delete values[input.name]
  }
  return values
}

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

function explain(control: Control): string {
  const { validity: wrong, type } = control
  if (wrong.customError) return control.validationMessage
  if (wrong.valueMissing) {
    if (type === 'checkbox') return 'Tick this box to go on.'
    if (type === 'radio' || type === 'file' || type === 'select-one') return 'Choose one.'
    return 'Fill this in.'
  }
  if (wrong.badInput) return type === 'number' ? 'Write a number.' : 'This is not complete.'
  if (wrong.typeMismatch) {
    return type === 'email'
      ? 'Write the whole email, like name@example.com.'
      : 'Write the whole address, starting with https://.'
  }
  if (wrong.tooShort) return `Write at least ${control.getAttribute('minlength')} characters.`
  if (control instanceof HTMLInputElement) {
    const { min, max, step } = control
    if (wrong.rangeUnderflow) return type === 'number' ? `Use ${min} or more.` : 'Too early.'
    if (wrong.rangeOverflow) return type === 'number' ? `Use ${max} or less.` : 'Too late.'
    if (wrong.stepMismatch && type === 'number') {
      return Number(step || 1) === 1 ? 'Write a whole number.' : `Use steps of ${step}.`
    }
  }
  return control.title || 'Check how this is written.'
}

/** What the browser can already see is wrong, in our own words. The server still checks everything. */
export function findMistakes(form: HTMLFormElement): Record<string, string> {
  const found: Record<string, string> = {}
  for (const control of form.querySelectorAll<Control>('input[name],textarea[name],select[name]')) {
    if (control.willValidate && !control.validity.valid) found[control.name] ??= explain(control)
  }
  for (const group of form.querySelectorAll<HTMLElement>('[data-needs-one]:not(:disabled)')) {
    const name = group.dataset.needsOne
    if (name && !group.querySelector(':checked')) found[name] ??= 'Choose at least one.'
  }
  return found
}
