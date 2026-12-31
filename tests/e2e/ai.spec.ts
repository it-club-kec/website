import AxeBuilder from '@axe-core/playwright'
import { createHash, randomBytes } from 'node:crypto'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { fillLogin, openSession, setUpApp } from '../support/sessions'
import { borrowSettings } from '../support/settings'
import { sql, tag } from '../support/sql'

const run = tag()
test.afterAll(() => {
  sql(
    `delete from public.posts where slug like '%-${run}'; delete from public.media where alt like '%-${run}'`,
  )
  removePeople()
})

test('@db an AI tool connects only while the switch is on, after the second step and a yes', async ({
  page,
  browser,
  request,
}) => {
  test.slow()
  const putBack = await borrowSettings()
  try {
    const admin = await (await browser.newContext()).newPage()
    await openSession(admin.context(), await makePerson('super_admin'), true)
    await admin.goto('/dashboard/pages/links')
    await expect(admin.getByText('the tools of everybody else are disconnected')).toBeVisible()
    const ai = (name: string) => admin.getByRole('radio', { name })
    await expect(ai('Nobody')).toBeChecked()
    expect((await new AxeBuilder({ page: admin }).analyze()).violations).toEqual([])
    expect((await request.get('/.well-known/oauth-authorization-server')).status()).toBe(404)
    await ai('Nobody').focus()
    await admin.keyboard.press('ArrowDown')
    await expect(admin.getByText('AI tools: Only super admins')).toBeVisible()
    await admin.keyboard.press('ArrowDown')
    await expect(admin.getByText('AI tools: Everybody on the team')).toBeVisible()
    await expect(ai('Everybody on the team')).toBeChecked()

    await expect(async () => {
      expect((await request.get('/.well-known/oauth-protected-resource')).status()).toBe(200)
    }).toPass()
    const about = await request.get('/.well-known/oauth-protected-resource')
    const { resource } = (await about.json()) as { resource: string }
    const redirect = 'https://claude.ai/api/mcp/auth_callback'
    const verifier = randomBytes(32).toString('base64url')
    const asked = new URLSearchParams({
      response_type: 'code',
      client_id: 'https://claude.ai/oauth/mcp-oauth-client-metadata',
      redirect_uri: redirect,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      resource,
      state: 'from-the-tool',
    })
    const address = `/dashboard/settings/connect?${asked}`

    // What the tool asked for has to come through the login and through setting up the app.
    const writer = await makePerson('lead_writer')
    await page.goto(address)
    await expect(page).toHaveURL(/\/login\?next=/)
    await fillLogin(page, writer)
    await expect(page.getByRole('heading', { name: 'Set up the second step' })).toBeVisible()
    await setUpApp(page, writer)
    await expect(page.getByRole('heading', { name: 'Connect Claude' })).toBeVisible()
    await expect(page.getByText('The answer goes to claude.ai.')).toBeVisible()
    await expect(page.getByText(resource, { exact: true })).toBeVisible()
    await expect(page.getByText('If you were adding another server')).toBeVisible()
    await expect(page.getByRole('checkbox')).toHaveCount(2)
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.reload()
      await expect(page.getByRole('heading', { name: 'Connect Claude' })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    const size = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: 700 })
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth)
    expect(await wide()).toBeLessThanOrEqual(320)

    await page.route('https://claude.ai/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Claude</title>Back' }),
    )
    const no = await page.getByRole('link', { name: 'No, go back' }).getAttribute('href')
    expect(no).toContain(`${redirect}?error=access_denied&state=from-the-tool&iss=`)

    await page.getByRole('checkbox', { name: 'Guides and articles' }).focus()
    await page.keyboard.press('Space')
    await page.getByLabel('Your password').fill(writer.password)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/^https:\/\/claude\.ai\/api\/mcp\/auth_callback\?code=kec_/)

    // Now as the tool: a draft and a description, on the real server.
    const given = await request.post('/api/mcp/token', {
      form: {
        grant_type: 'authorization_code',
        code: new URL(page.url()).searchParams.get('code')!,
        code_verifier: verifier,
        redirect_uri: redirect,
        client_id: asked.get('client_id')!,
        resource,
      },
    })
    const { access_token } = (await given.json()) as { access_token: string }
    const runTool = async (name: string, values: object) => {
      const answer = await request.post('/api/mcp', {
        headers: {
          authorization: `Bearer ${access_token}`,
          accept: 'application/json, text/event-stream',
        },
        data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: values } },
      })
      return answer.text()
    }
    const project = test.info().project.name
    const title = `By a tool on a ${project}`
    const slug = `${project}-${run}`
    const made = await runTool('post_create', { kind: 'guide', title, slug, markdown: 'Hello.' })
    const editor = /https?:[^"\\]*\/guides\/\d+/.exec(made)?.[0]
    expect(editor, made).toBeTruthy()
    const picture = Number(
      sql(`insert into public.media (owner, bucket, state, alt, width, height)
        values ('${writer.id}', 'site', 'ready', 'old-${run}', 10, 10) returning id`),
    )
    const alt = `A desk ${project}-${run}`
    expect(await runTool('picture_describe', { id: picture, version: 1, alt })).toContain('saved')
    expect(sql(`select alt from public.media where id = ${picture}`)).toBe(alt)
    await page.goto(new URL(editor!).pathname)
    await expect(page.getByLabel('Title')).toHaveValue(title)

    await page.goto('/dashboard/settings')
    await expect(page.getByRole('heading', { name: 'Connected AI tools' })).toBeVisible()
    expect(await wide()).toBeLessThanOrEqual(320)
    await page.setViewportSize(size)

    // Any other tool registers first, and its answer goes to a program on the same computer.
    const cursor = 'cursor://anysphere.cursor-mcp/oauth/callback'
    const loopback = 'http://127.0.0.1:47654/oauth/callback'
    for (const [client_name, own, heading] of [
      ['Cursor', cursor, 'Connect Cursor'],
      ['Somebody', loopback, 'Connect an AI tool'],
    ] as const) {
      const registered = await request.post('/api/mcp/register', {
        data: { client_name, redirect_uris: [own] },
      })
      expect(registered.status()).toBe(201)
      const { client_id } = (await registered.json()) as { client_id: string }
      const mine = new URLSearchParams({
        ...Object.fromEntries(asked),
        ...{ client_id, redirect_uri: own },
      })
      await page.goto(`/dashboard/settings/connect?${mine}`)
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
      await expect(
        page.getByText('chose its name itself. The answer goes to a program on this'),
      ).toBeVisible()
      await expect(page.getByRole('link', { name: 'No, go back' })).toHaveAttribute(
        'href',
        new RegExp(`^${own}\\?error=access_denied`),
      )
    }
    await page.route('http://127.0.0.1:47654/**', (route) => route.fulfill({ body: 'Back' }))
    await page.getByLabel('Your password').fill(writer.password)
    await page.getByRole('button', { name: 'Connect an AI tool' }).click()
    await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:47654\/oauth\/callback\?code=kec_/)

    await page.goto(
      `/dashboard/settings/connect?${asked}&client_id=x`.replace('claude.ai', 'evil.example'),
    )
    await expect(page.getByRole('heading', { name: 'This tool cannot connect' })).toBeVisible()

    await ai('Only super admins').click()
    await expect(admin.getByText('AI tools: Only super admins')).toBeVisible()
    await expect(async () => {
      await page.goto(address)
      await expect(page.getByRole('heading', { name: 'AI tools are switched off' })).toBeVisible({
        timeout: 500,
      })
    }).toPass()
    // The site remembers the choice, so the next test needs the first one again through the page.
    await ai('Nobody').click()
    await expect(admin.getByText('AI tools: Nobody')).toBeVisible()
  } finally {
    putBack()
  }
})
