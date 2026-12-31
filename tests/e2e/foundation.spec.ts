import { expect, test } from '../support/browser'

test('the home page has one headline', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
})

for (const theme of ['light', 'dark'] as const) {
  test(`a first visit follows a ${theme} device before the first paint`, async ({ browser }) => {
    const page = await (await browser.newContext({ colorScheme: theme })).newPage()
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page.locator('meta[name=theme-color]').first()).toHaveAttribute(
      'content',
      theme === 'dark' ? '#1c1c1c' : '#fcfcfc',
    )
  })
}

test('staff pages get a new nonce each time and are never cached', async ({ request }) => {
  const policies = await Promise.all(
    [1, 2].map(async () => {
      const response = await request.get('/dashboard', { maxRedirects: 0 })
      expect(response.headers()['cache-control']).toContain('no-store')
      return response.headers()['content-security-policy']
    }),
  )
  expect(policies[0]).toContain("'nonce-")
  expect(policies[0]).not.toEqual(policies[1])
})

test('public pages are prebuilt and protected', async ({ request }) => {
  const { 'content-security-policy': policy, ...headers } = (await request.get('/about')).headers()
  expect(headers['cache-control']).toContain('s-maxage')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(policy).toContain("frame-ancestors 'none'")
})

test('home is prebuilt, only its photos and people are made for each visit', async ({
  request,
}) => {
  const response = await request.get('/')
  expect(response.headers()['x-nextjs-postponed']).toBe('1')
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
})

test('an unknown address answers 404', async ({ page }) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
})
