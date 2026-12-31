import { afterAll, beforeEach, expect, test } from 'vitest'
import { z } from 'zod'
import { invitePerson, resetSecondStep, setAccount } from '@/features/staff/actions'
import { staffAction } from '@/lib/action'
import { setSwitch, saveSettings } from '@/features/site/setting-actions'
import { giveMessage } from '@/features/messages/staff-actions'
import { everyRight, roleRights, type Right, type Role } from '@/lib/auth/rights'
import { requireRight } from '@/lib/auth/staff'
import { sessionDb } from '@/lib/db/session'
import {
  accountOf,
  become,
  elsewhere,
  logIn,
  logInWithApp,
  makePerson,
  passSecondStep,
  removePeople,
  sql,
  tag,
  type Person,
} from '../support/people'
import { browser } from '../support/request'

beforeEach(() => browser.cookies.clear())
afterAll(removePeople)

const saved = ({ id }: { id: string }) =>
  sql(`select concat_ws('|', role, status, writer_from, array_to_string(rights, ','))
    from public.staff_accounts where user_id = '${id}'`)
const tick = ({ id }: Person, rights: Right[]) =>
  sql(`update public.staff_accounts set rights = '{${rights.join()}}' where user_id = '${id}'`)
const publish = staffAction({
  name: `test.${tag()}`,
  right: 'publish',
  input: z.strictObject({}),
  run: async () => 'done',
})

test('the site and the database tick the same rights for each role', () => {
  for (const [role, rights] of Object.entries(roleRights)) {
    expect(sql(`select array_to_string(private.role_rights('${role}'), ',')`), role).toBe(
      [...rights].sort().join(),
    )
  }
})

test('a right opens an action, whatever the role, and a removed right closes it at once', async () => {
  const boss = await makePerson('admin')
  const person = await makePerson('maintainer')
  await logInWithApp(person)
  expect(await publish({})).toMatchObject({ problem: 'not_allowed' })

  await logInWithApp(boss)
  const give = (rights: Right[]) =>
    setAccount({
      userId: person.id,
      role: 'maintainer',
      status: 'active',
      rights,
      password: boss.password,
    })
  expect(await give(['publish'])).toMatchObject({ ok: true })
  const theirs = await elsewhere(async () => {
    await logInWithApp(person)
    expect(await requireRight('publish')).toMatchObject({ role: 'maintainer' })
    return publish({})
  })
  expect(theirs.answer).toEqual({ ok: true, data: 'done' })

  expect(await give([])).toMatchObject({ ok: true })
  expect(saved(person)).toBe('maintainer|active|')
  become(theirs.there)
  expect(await publish({})).toMatchObject({ problem: 'login' })
  await logInWithApp(person)
  expect(await publish({})).toMatchObject({ problem: 'not_allowed' })
})

test('only a super admin makes, changes or removes an admin', async () => {
  const [boss, other] = [await makePerson('admin'), await makePerson('admin')]
  const [top, person] = [await makePerson('super_admin'), await makePerson('maintainer')]
  await logInWithApp(boss)
  const { password } = boss
  const email = `test-${tag()}@example.test`
  for (const answer of [
    await setAccount({ userId: person.id, role: 'admin', status: 'active', password }),
    await setAccount({ userId: person.id, role: 'super_admin', status: 'active', password }),
    await setAccount({ userId: other.id, role: 'maintainer', status: 'active', password }),
    await setAccount({ userId: other.id, role: 'admin', status: 'disabled', password }),
    await setAccount({ userId: top.id, role: 'super_admin', status: 'disabled', password }),
    await resetSecondStep({ userId: other.id, password }),
  ]) {
    expect(answer).toMatchObject({
      problem: 'refused',
      message: 'Only a super admin can make, change or remove an admin.',
    })
  }
  expect([other, top, person].map((one) => saved(one).split('|').slice(0, 2).join())).toEqual([
    'admin,active',
    'super_admin,active',
    'maintainer,active',
  ])
  expect(await invitePerson({ email, name: 'Test Person', role: 'admin', password })).toMatchObject(
    { problem: 'refused' },
  )
  expect(accountOf(email)).toBe('')

  await logInWithApp(top)
  expect(
    await setAccount({
      userId: person.id,
      role: 'admin',
      status: 'active',
      password: top.password,
    }),
  ).toMatchObject({ ok: true })
  expect(saved(person)).toContain('admin|active')
})

test('nobody raises themselves past our website', async () => {
  for (const role of ['writer', 'lead_writer', 'maintainer', 'admin'] as Role[]) {
    const person = await makePerson(role)
    await logInWithApp(person)
    const db = await sessionDb()
    const mine = db.from('staff_accounts')
    for (const change of [
      { role: 'super_admin' },
      { rights: ['publish'] },
      { writer_from: 'club' },
    ])
      expect((await mine.update(change).eq('user_id', person.id)).error?.code).toBe('42501')
    const { error } = await db.rpc('staff_set_role', {
      p_actor: person.id,
      p_user: person.id,
      p_role: 'super_admin',
      p_status: 'active',
    })
    expect(error?.code).toBe('42501')
    expect(saved(person)).toContain(`${role}|active`)
  }
})

test('an admin gives no right they do not have', async () => {
  const [boss, person] = [await makePerson('admin'), await makePerson('maintainer')]
  tick(boss, ['write'])
  await logInWithApp(boss)
  const answer = await setAccount({
    userId: person.id,
    role: 'maintainer',
    status: 'active',
    rights: ['publish'],
    password: boss.password,
  })
  expect(answer).toMatchObject({ message: 'You can only give rights that you have yourself.' })
  expect(saved(person)).toBe('maintainer|active|events,scores')
})

test('whoever may see personal data needs the second step', async () => {
  const person = await makePerson('maintainer')
  const problems: Record<string, unknown> = {}
  for (const right of everyRight) {
    tick(person, [right])
    await logIn(person)
    problems[right] = await requireRight(right).then(
      () => 'none',
      ({ problem }) => problem,
    )
  }
  const second_step = 'second_step'
  expect(problems).toEqual({
    ...{ write: 'none', publish: 'none', pages: 'none' },
    ...{ events: second_step, scores: second_step, inbox: second_step },
    ...{ certificates: second_step, contacts: second_step },
  })
  await passSecondStep()
  expect(await requireRight('contacts')).toMatchObject({ secondStep: true })
})

test('a writer comes from the club or the community, and nobody forgets to say which', async () => {
  const [boss, person] = [await makePerson('admin'), await makePerson(null)]
  await logInWithApp(boss)
  const change = { userId: person.id, status: 'active' as const, password: boss.password }
  expect(await setAccount({ ...change, role: 'writer' })).toMatchObject({
    fields: { writerFrom: 'Choose one.' },
  })
  await setAccount({ ...change, role: 'writer', writerFrom: 'community' })
  expect(saved(person)).toBe('writer|active|community|write')
  await setAccount({ ...change, role: 'lead_writer' })
  expect(saved(person)).toBe('lead_writer|active|publish,write')
})

test('an old page does not give a removed right back', async () => {
  const [boss, person] = [await makePerson('admin'), await makePerson('maintainer')]
  tick(person, ['events', 'scores'])
  await logInWithApp(boss)
  const save = (known: Right[], status: 'active' | 'disabled' = 'active') =>
    setAccount({
      userId: person.id,
      role: 'maintainer',
      status,
      known: { role: 'maintainer', rights: known },
      password: boss.password,
    })
  expect(await save(['events', 'publish', 'scores'])).toMatchObject({ problem: 'changed' })
  expect(await save([], 'disabled')).toMatchObject({ problem: 'changed' })
  expect(saved(person)).toBe('maintainer|active|events,scores')
  expect(await save(['events', 'scores'], 'disabled')).toMatchObject({ ok: true })
})

test('an admin cannot break the open invitation of an admin', async () => {
  const [boss, invited] = [await makePerson('admin'), await makePerson('admin')]
  sql(`update auth.users set email_confirmed_at = null, encrypted_password = 'as before'
    where id = '${invited.id}'`)
  await logInWithApp(boss)
  const answer = await invitePerson({
    email: invited.email,
    name: 'Test Person',
    role: 'maintainer',
    password: boss.password,
  })
  expect(answer).toMatchObject({
    message: 'Only a super admin can make, change or remove an admin.',
  })
  expect(sql(`select encrypted_password from auth.users where id = '${invited.id}'`)).toBe(
    'as before',
  )
})

test('a tick opens its own part of the settings and the inbox, and nothing for admins only', async () => {
  const person = await makePerson('maintainer')
  const give = { id: 1, to: null }
  const words = {} as Parameters<typeof saveSettings>[0]
  tick(person, ['pages'])
  await logInWithApp(person)
  expect(await saveSettings(words)).toMatchObject({ problem: 'invalid' })
  expect(await setSwitch({ name: 'email', on: true })).toMatchObject({ problem: 'not_allowed' })
  expect(await giveMessage(give as never)).toMatchObject({ problem: 'not_allowed' })

  const reader = await makePerson('maintainer')
  tick(reader, ['inbox'])
  await logInWithApp(reader)
  expect(await saveSettings(words)).toMatchObject({ problem: 'not_allowed' })
  expect(await giveMessage({} as never)).toMatchObject({ problem: 'invalid' })
})
