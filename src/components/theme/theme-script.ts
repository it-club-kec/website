export const themeKey = 'theme'
export const themeColors = { light: '#fcfcfc', dark: '#1c1c1c' }

/**
 * Sets the theme, then keeps the page in step with the device, until the person chooses, and with every other
 * open tab. It is sent as text, so it may only use its own two arguments and what the browser has.
 */
function startTheme(key: string, colors: typeof themeColors) {
  const root = document.documentElement
  const device = matchMedia('(prefers-color-scheme: dark)')

  const saved = () => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  const paintBar = () => {
    const color = root.dataset.theme === 'dark' ? colors.dark : colors.light
    document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]').forEach((tag) => {
      if (tag.content !== color) tag.content = color
    })
  }
  const show = (choice: string | null) => {
    const followed = device.matches ? 'dark' : 'light'
    const theme = choice === 'light' || choice === 'dark' ? choice : followed
    if (root.dataset.theme && root.dataset.theme !== theme) {
      root.dataset.themeChanging = ''
      requestAnimationFrame(() =>
        requestAnimationFrame(() => root.removeAttribute('data-theme-changing')),
      )
    }
    root.dataset.theme = theme
    paintBar()
  }

  show(saved())
  device.addEventListener('change', () => show(saved()))
  addEventListener('storage', (event) => {
    if (event.key === null || event.key === key) show(event.newValue)
  })
  // Next writes new theme-color tags on every page change.
  new MutationObserver(paintBar).observe(document.head, { childList: true })
}

/** Runs in the page head before the first paint, so a page never flashes in the wrong theme. */
export const themeScript = `(${startTheme.toString()})(${JSON.stringify(themeKey)},${JSON.stringify(themeColors)})`

export function startThemeIfMissing() {
  if (!document.documentElement.dataset.theme) startTheme(themeKey, themeColors)
}
