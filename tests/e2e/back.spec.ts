import { makePerson, removePeople } from '../support/accounts'
import { awake, expect, test } from '../support/browser'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'
import { madeUpTeam } from '../support/team'

const team = madeUpTeam()
test.afterAll(() => {
  team.remove()
  removePeople()
})

const seen = { visible: true } as const

test('Back on a phone and Esc everywhere go to the page before, or to the one above', async ({
  page,
  isMobile,
}) => {
  const back = page.getByRole('link', { name: 'Back', exact: true }).filter(seen)
  const goBack = () => (isMobile ? back.click() : page.keyboard.press('Escape'))
  await page.goto('/about')
  await expect(back).toHaveCount(isMobile ? 1 : 0)
  await page.locator('footer').getByRole('link', { name: 'Team' }).click()
  await expect(page).toHaveURL('/team')
  await goBack()
  await expect(page).toHaveURL('/about')

  // Nothing of ours is before this one.
  await page.goto('about:blank')
  await page.goto('/dristi/ctf')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await awake(page.locator('main#content'))
  await goBack()
  await expect(page).toHaveURL('/dristi')
  await page.goto('/')
  await expect(back).toHaveCount(0)
})

test('Esc first closes a menu, and leaves a field, before it goes back', async ({
  page,
  isMobile,
}) => {
  await page.goto('/contact')
  if (isMobile) {
    await page.getByRole('button', { name: 'Open menu' }).click()
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden()
  }
  const field = page.getByRole('main').getByRole('textbox').first()
  await awake(field)
  await field.fill('Asha')
  await page.keyboard.press('Escape')
  await expect(field).not.toBeFocused()
  await expect(field).toHaveValue('Asha')
  await expect(page).toHaveURL('/contact')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/')
})

test('@db the parts of a yak are saved, and Back asks before it throws words away', async ({
  page,
}) => {
  await openSession(page.context(), await makePerson('admin'), true)
  const name = team.name('Yak')
  const id = sql(`insert into public.people (name) values ('${name}') returning id`)
  await page.goto('/dashboard/team')
  await page.goto(`/dashboard/team/${id}`)
  const pick = (group: string, part: string) =>
    page.getByRole('group', { name: group, exact: true }).getByText(part, { exact: true }).click()
  await pick('Hair', 'Curly')
  await page.getByRole('radiogroup', { name: 'Color of the hair' }).getByText('White').click()
  await pick('On the head', 'Dhaka topi')
  await page.getByText('Eyelashes').click()

  const question = page.getByRole('dialog', { name: 'Leave without saving?' })
  await page.getByRole('link', { name: 'Back', exact: true }).filter(seen).click()
  await question.getByRole('button', { name: 'Stay here' }).click()
  await page.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('Escape')
  await expect(question).toBeVisible()
  await question.getByRole('button', { name: 'Stay here' }).click()

  await page.getByRole('button', { name: 'Save', exact: true }).filter(seen).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  expect(
    sql(
      `select concat_ws(',', hair, hair_color, lashes, extra, clothes) from public.people where id = ${id}`,
    ),
  ).toBe('curly,white,t,dhaka-topi,hoodie')
  await page.getByRole('heading', { level: 1 }).click()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/dashboard/team')
})
