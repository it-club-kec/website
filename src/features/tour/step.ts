export type Step = {
  /** The `data-tour` of what the step explains. A list is shown as one area, from the first to the last. */
  at: string | readonly string[]
  title: string
  text: string | readonly { name: string; text: string }[]
}

const isVisible = (element: Element) =>
  element.getBoundingClientRect().height > 0 &&
  getComputedStyle(element).visibility === 'visible' &&
  !element.closest('dialog:not([open])')

/** What is really on the screen: the menu, for example, is on the page twice and shown once. */
export const marked = ({ at }: Step) =>
  [at]
    .flat()
    .flatMap((name) => [...document.querySelectorAll(`[data-tour="${name}"]`)])
    .filter(isVisible)

export const canShow = (step: Step) => marked(step).length > 0
