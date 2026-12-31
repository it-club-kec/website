import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom draws nothing, and the writer asks where the cursor stands.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
const nowhere = () => new DOMRect()
Range.prototype.getBoundingClientRect ??= nowhere
Range.prototype.getClientRects ??= () => [nowhere()] as unknown as DOMRectList
