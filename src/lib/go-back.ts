/** Before "Back" and Esc leave the page. A form with something that is not saved cancels it and asks first. */
export const beforeBack = 'itclub:before-back'
export type BeforeBack = CustomEvent<{ go: () => void }>

/** True when the browser's own "back" stays on this website, and does not lead to a log-in that is done. */
function canGoBack() {
  const { currentEntry, entries } = window.navigation ?? {}
  if (!currentEntry || !entries) return false
  const before = window.navigation.entries()[currentEntry.index - 1]?.url
  return Boolean(before) && !/^\/(login|sign-up|reset-password)/.test(new URL(before!).pathname)
}

export function goBack(otherwise: () => void) {
  const go = () => (canGoBack() ? history.back() : otherwise())
  const event: BeforeBack = new CustomEvent(beforeBack, { cancelable: true, detail: { go } })
  if (window.dispatchEvent(event)) go()
}
