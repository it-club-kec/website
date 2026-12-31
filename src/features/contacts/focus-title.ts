/** After a form is gone or new, the focus goes to the title of its box, and not back to the top of the page. */
export function focusTitle(inside: HTMLElement | null) {
  const title = inside?.closest('section')?.querySelector<HTMLElement>('h2')
  if (!title) return
  title.tabIndex = -1
  title.style.outline = 'none'
  title.focus()
}
