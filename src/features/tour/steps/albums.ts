import type { Step } from '../step'

export const albumSteps = [
  {
    at: 'album-upload',
    title: 'Add the photos',
    text: 'Drop all of them here at once. Keep the page open until they are in.',
  },
  {
    at: 'album-photos',
    title: 'Your photos',
    text: 'The three dots on a photo have more, for example to take it down.',
  },
  {
    at: 'album-agreed',
    title: 'Ask the people first',
    text: 'Tick this only when the people in the photos are fine with it. New photos need a new yes.',
  },
  {
    at: 'page-buttons',
    title: 'Save or publish',
    text: 'Turn on “Show in the gallery” when the album is ready, then press this button.',
  },
] satisfies readonly Step[]
