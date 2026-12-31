import { expect, test } from '../support/browser'
import { everyoneCanUse } from '../support/scores-pages'
import { sql } from '../support/sql'

const slug = 'your-first-three-flags'

test('@db the three hidden flags of the CTF article can all be found', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'One article for both would meet itself.')
  test.setTimeout(120_000)
  sql(`insert into public.posts (kind, slug, title, summary, theme, blocks, author, state, published_at)
    select 'article', '${slug}', 'Three hidden flags', 'Find them all with your browser.', 'how-to',
      '[{"id":1,"type":"text","text":[{"text":"Look closely."}]}]', user_id, 'published', now()
    from public.staff_accounts limit 1 on conflict do nothing`)
  try {
    const said: string[] = []
    page.on('console', (message) => said.push(message.text()))
    await page.goto(`/blog/${slug}`)
    const box = page.getByRole('region', { name: 'Your flags' })
    const flag = box.getByLabel('Flag')
    const send = async (text: string) => {
      await flag.fill(text)
      await box.getByRole('button', { name: 'Check it' }).click()
    }
    const flagIn = (text: string) => /KEC\{[a-z_]+\}/.exec(text)![0]

    await send('hello')
    await expect(box.getByText('A flag looks like KEC{some_words}')).toBeVisible()
    await send('KEC{wrong}')
    await expect(box.getByText('This is not one of the three')).toBeVisible()

    await expect.poll(() => said.join()).toContain('KEC{')
    await send(flagIn(said.find((line) => line.includes('KEC{'))!))
    await expect(box.getByRole('status')).toHaveText('That is a flag! 1 of 3.')

    const door = await page.context().newPage()
    await door.goto((await box.getByRole('link', { name: 'A secret door' }).getAttribute('href'))!)
    await send(flagIn((await door.getByRole('main').textContent())!))
    await expect(box.getByRole('status')).toHaveText('That is a flag! 2 of 3.')
    await expect(door.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)

    const source = await (await page.request.get(`/blog/${slug}`)).text()
    expect(source).not.toContain('the_console')
    await send(flagIn(source))
    await expect(box.getByRole('status')).toContainText('All three!')
    await expect(box.getByText('not yet')).toHaveCount(0)
    await everyoneCanUse(page, [`/blog/${slug}`, '/secret-door'])
  } finally {
    sql(`delete from public.posts where slug = '${slug}'`)
  }
})
