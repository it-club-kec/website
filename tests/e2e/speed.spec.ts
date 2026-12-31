import type { Request } from '@playwright/test'
import { expect, test } from '../support/browser'

const limits = { script: 170_000, image: 300_000 }

for (const path of [
  '/',
  '/guides',
  '/guides/your-first-ctf',
  '/blog',
  '/blog/what-we-learned-running-a-ctf',
  '/search',
  '/search?q=python',
  '/team',
  '/about',
  '/privacy',
  '/contact',
  '/join',
  '/events',
  '/events/first-website',
  '/cancel-seat',
  '/ticket',
  '/feedback',
  '/certificates',
  '/certificates/mine',
  '/gallery',
  '/gallery/talk-night',
  '/dristi',
  '/dristi/hackathon',
  '/dristi/ctf',
  '/dristi/ctf/look-behind-the-page',
  '/dristi/games',
  '/dristi/register',
  '/events/dristi-ctf',
]) {
  test(`${path} stays inside the speed limits${path.includes('?') ? ' @db' : ''}`, async ({
    page,
  }) => {
    const finished: Request[] = []
    page.on('requestfinished', (request) => finished.push(request))
    await page.goto(path, { waitUntil: 'networkidle' })
    const bytes = { script: 0, image: 0 }
    for (const request of finished) {
      const type = request.resourceType()
      if (type !== 'script' && type !== 'image') continue
      bytes[type] += (await request.sizes()).responseBodySize
    }
    expect(bytes.script, 'JavaScript, compressed').toBeGreaterThan(0)
    expect(bytes.script, 'JavaScript, compressed').toBeLessThan(limits.script)
    expect(bytes.image, 'pictures on the first view').toBeLessThan(limits.image)

    const shift = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          let total = 0
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              total += (entry as unknown as { value: number }).value
          }).observe({ type: 'layout-shift', buffered: true })
          setTimeout(() => done(total), 300)
        }),
    )
    expect(shift, 'things that jump while loading').toBeLessThan(0.1)
  })
}
