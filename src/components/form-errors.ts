export type PlacedErrors = {
  /** By the name of the field that shows it. */
  onFields: Record<string, string>
  /** For the message at the end of the form. `name` is empty when it belongs to no field. */
  inMessage: { name: string; words: string }[]
}

const isHidden = (field: Element) => field.closest('[hidden], details:not([open])') !== null
const closedTab = (field?: Element) => field?.closest('[role=tabpanel][hidden]')

const labelOf = (field: HTMLElement) =>
  field.querySelector('legend')?.textContent ??
  field.getAttribute('aria-label') ??
  (field as HTMLInputElement).labels?.[0]?.textContent

/**
 * Finds a place for every error, so none is lost. `links.github` goes to the field with that name,
 * then to a field named `links`. What nobody could see on a field goes in the message.
 * When every wrong field is in a closed tab, the tab of the first one opens.
 */
export function placeErrors(form: HTMLFormElement, errors: Record<string, string>): PlacedErrors {
  const fields = [...form.querySelectorAll<HTMLElement>('[data-field]')]
  const nameOf = (field: HTMLElement) => field.dataset.field ?? ''
  const found = Object.entries(errors).map(([path, words]) => ({
    words,
    field:
      fields.find((field) => nameOf(field) === path) ??
      fields.find((field) => path.startsWith(`${nameOf(field)}.`)),
  }))

  const wrong = fields.filter((field) => found.some((one) => one.field === field))
  const opened = wrong.every(isHidden) ? closedTab(wrong[0]) : undefined
  document.getElementById(opened?.getAttribute('aria-labelledby') ?? '')?.click()

  const placed: PlacedErrors = { onFields: {}, inMessage: [] }
  for (const { field, words } of found) {
    if (!field) {
      placed.inMessage.push({ name: '', words })
      continue
    }
    const name = nameOf(field)
    if (name in placed.onFields) continue
    placed.onFields[name] = words
    if (isHidden(field) && (!opened || closedTab(field) !== opened)) {
      placed.inMessage.push({ name, words: `${labelOf(field)}: ${words}` })
    }
  }
  return placed
}

/** Without the error of a field that was just changed. Nothing left means no message either. */
export function forgetError(errors: PlacedErrors, name: string): PlacedErrors | null {
  const onFields = Object.fromEntries(
    Object.entries(errors.onFields).filter(([field]) => field !== name),
  )
  const inMessage = errors.inMessage.filter((one) => one.name !== name)
  return Object.keys(onFields).length + inMessage.length > 0 ? { onFields, inMessage } : null
}
