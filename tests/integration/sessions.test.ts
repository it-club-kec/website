import { afterAll, beforeEach, expect, onTestFinished, test } from 'vitest'
import { currentAccount, requireStaff, anyStaff } from '@/lib/auth/staff'
import { adminDb } from '@/lib/db/admin'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { nameField } from '@/lib/person-fields'
import {
  appCode,
  become,
  elsewhere,
  logIn,
  logInWithApp,
  makePerson,
  passSecondStep,
  removePeople,
  sql,
  token,
} from '../support/people'
import { browser } from '../support/request'

beforeEach(() => browser.cookies.clear())
afterAll(removePeople)

const setRole = async (actor: string, user: string, role: string | null, status: string) =>
  adminDb.rpc('staff_set_role', {
    p_actor: actor,
    p_user: user,
    p_role: role as string,
    p_status: status,
  })
/** Straight to the database, past our website, with a token that has not run out yet. */
const askDatabase = (bearer: string, name: string) =>
  fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  })
const seesDrafts = async (bearer: string) => {
  const response = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/events?select=slug&state=eq.draft&limit=1`,
    {
      headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY!, Authorization: `Bearer ${bearer}` },
    },
  )
  return ((await response.json()) as unknown[]).length > 0
}

test('a new role or a switched-off account ends every session at once', async () => {
  const boss = await makePerson('admin')
  const person = await makePerson('maintainer')
  await logIn(person)
  const other = await elsewhere(() => logIn(person))
  const old = await token()
  const draft = `test-${boss.id.slice(0, 8)}`
  onTestFinished(() => void sql(`delete from public.events where slug = '${draft}'`))
  sql(`insert into public.events (slug, title, kind, starts_at, ends_at)
    values ('${draft}', 'Test', 'talk', now(), now() + interval '1 hour')`)
  expect(await seesDrafts(old)).toBe(true)

  must(await setRole(boss.id, person.id, 'writer', 'active'))
  expect(await currentAccount()).toBeNull()
  become(other.there)
  expect(await currentAccount()).toBeNull()
  expect(await seesDrafts(old)).toBe(false)

  await logIn(person)
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'writer' })
  must(await setRole(boss.id, person.id, 'writer', 'disabled'))
  expect(await currentAccount()).toBeNull()
})

test('an approval keeps the session of the waiting person', async () => {
  const boss = await makePerson('admin')
  const person = await makePerson(null)
  await logIn(person)
  await expect(requireStaff(anyStaff)).rejects.toMatchObject({ problem: 'not_allowed' })
  must(await setRole(boss.id, person.id, 'writer', 'active'))
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'writer' })
})

test('an ended session is dead in the database too, although its token still runs', async () => {
  await logInWithApp(await makePerson('admin'))
  const old = await token()
  expect((await askDatabase(old, 'activity_list')).status).toBe(200)
  await (await sessionDb()).auth.signOut({ scope: 'global' })
  expect((await askDatabase(old, 'activity_list')).status).toBe(403)
})

test('only admins with the second step get the list of people', async () => {
  for (const person of [
    await makePerson('writer'),
    await makePerson('maintainer'),
    await makePerson(null),
    await makePerson('admin', 'disabled'),
    await makePerson('admin'),
  ]) {
    await logIn(person)
    expect((await (await sessionDb()).rpc('staff_list')).error?.code).toBe('42501')
  }
  await passSecondStep()
  const people = must(await (await sessionDb()).rpc('staff_list'))
  expect(people.find(({ second_step }) => second_step)).toBeDefined()
  browser.cookies.clear()
  expect((await (await sessionDb()).rpc('staff_list')).error).not.toBeNull()
})

test('an admin logs in again after 30 days, or after 7 days without a visit', async () => {
  const [boss, writer] = [await makePerson('admin'), await makePerson('writer')]
  const own = `user_id = '${boss.id}'`
  // The nightly cleaning looks at every account, so all of it is taken back.
  const left = (days: { login: number; visit?: number }) =>
    sql(`begin;
      update auth.sessions set created_at = now() - interval '${days.login} days',
        refreshed_at = now() at time zone 'utc' - ${days.visit === undefined ? 'null::interval' : `interval '${days.visit} days'`}
        where user_id in ('${boss.id}', '${writer.id}');
      select private.clean_accounts();
      select count(*) filter (where ${own}), count(*) from auth.sessions
        where user_id in ('${boss.id}', '${writer.id}'); rollback`)
  await logIn(writer)
  await logInWithApp(boss)
  expect(left({ login: 28, visit: 1 })).toBe('1|2')
  expect(left({ login: 30, visit: 1 })).toBe('0|1')
  expect(left({ login: 20, visit: 8 })).toBe('0|1')
  expect(left({ login: 8 })).toBe('0|1')

  // A visit counts because the login server writes down when it renews a session.
  await (await sessionDb()).auth.refreshSession()
  expect(
    sql(
      `select refreshed_at > (now() at time zone 'utc') - interval '1 minute' from auth.sessions where ${own}`,
    ),
  ).toBe('t')
})

test('a super admin can reset the lost second step of an admin, and nobody else can', async () => {
  const boss = await makePerson('super_admin')
  const person = await makePerson('admin')
  await logInWithApp(person)
  const old = await token()
  const reset = (actor: string) =>
    adminDb.rpc('staff_reset_second_step', { p_actor: actor, p_user: person.id })

  expect((await reset((await makePerson('maintainer')).id)).error?.code).toBe('42501')
  expect((await reset((await makePerson('admin', 'disabled')).id)).error?.code).toBe('42501')
  expect((await reset(person.id)).error?.message).toBe('own_account')
  expect((await reset((await makePerson('admin')).id)).error?.message).toBe('only_super_admin')
  const direct = await askDatabase(old, 'staff_reset_second_step')
  expect(direct.status).toBeGreaterThanOrEqual(400)

  must(await reset(boss.id))
  expect(await currentAccount()).toBeNull()
  expect((await askDatabase(old, 'activity_list')).status).toBe(403)
  await logIn(person)
  await expect(requireStaff(anyStaff)).rejects.toMatchObject({ problem: 'second_step' })
})

test('one super admin who can work always stays, and an invited one is not enough', async () => {
  const [boss, invited] = [await makePerson('super_admin'), await makePerson('super_admin')]
  await logInWithApp(boss)
  sql(`update auth.users set email_confirmed_at = null where id = '${invited.id}'`)
  // For a moment they are the only two super admins of this database. Nothing of it is kept.
  const bossLeaves = () =>
    sql(`begin; set local session_replication_role = replica;
      update public.staff_accounts set role = 'writer'
        where role = 'super_admin' and user_id not in ('${boss.id}', '${invited.id}');
      set local session_replication_role = origin;
      update public.staff_accounts set role = 'writer' where user_id = '${boss.id}'; rollback`)
  expect(bossLeaves).toThrow(/last_super_admin/)
  sql(`update auth.users set email_confirmed_at = now() where id = '${invited.id}'`)
  expect(bossLeaves).toThrow(/last_super_admin/)
  await logInWithApp(invited)
  expect(bossLeaves).not.toThrow()
})

test('whoever has an authenticator app needs its code, whatever the role', async () => {
  const writer = await makePerson('writer')
  await logIn(writer)
  const secret = await passSecondStep()
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'writer' })

  await logIn(writer)
  await expect(requireStaff(anyStaff)).rejects.toMatchObject({ problem: 'second_step' })
  const { mfa } = (await sessionDb()).auth
  const factor = (await mfa.listFactors()).data!.totp[0]!
  await mfa.challengeAndVerify({ factorId: factor.id, code: appCode(secret) })
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'writer' })
})

test('a person can change their own name and nothing else', async () => {
  const writer = await makePerson('writer')
  await logIn(writer)
  const db = await sessionDb()
  const change = (values: object) =>
    db
      .from('staff_accounts')
      .update(values as never)
      .eq('user_id', writer.id)
  expect((await change({ display_name: 'New Name' })).error).toBeNull()
  expect((await change({ role: 'admin' })).error?.code).toBe('42501')
  expect((await change({ rights: ['publish'] })).error?.code).toBe('42501')
  expect((await change({ writer_from: 'club' })).error?.code).toBe('42501')
  expect((await change({ status: 'active' })).error?.code).toBe('42501')
  expect((await change({ had_role: false })).error?.code).toBe('42501')
  expect((await change({ display_name: 'www.evil.example' })).error?.message).toBe('bad_name')
})

test('past our website a waiting or switched-off person cannot change the own name', async () => {
  for (const person of [await makePerson(null), await makePerson('writer', 'disabled')]) {
    await logIn(person)
    const db = await sessionDb()
    must(await db.from('staff_accounts').update({ display_name: 'X' }).eq('user_id', person.id))
    expect(
      sql(`select display_name from public.staff_accounts where user_id = '${person.id}'`),
    ).toBe('Test Person')
  }
})

test('the database allows the same names as the form', () => {
  const names = [
    ...['Asha', 'R.K. Sharma', 'S.Thapa', "D'Souza-Rai", 'आशा राई', 'Li 李', '李', 'श्\u200dरेष्ठ'],
    ...[
      'क्\u200cष',
      'e\u0301',
      'A1',
      '\u{20000}',
      'Ａｓｈａ',
      '\u0301',
      '\u2800',
      '\u200d\u200c',
      '...',
    ],
    ...[
      '\u3164',
      '\u115f\u1160',
      '',
      ' ',
      ' Asha',
      'Asha  Rai',
      'Asha\nRai',
      'Asha\u00a0Rai',
      '\u{1f98a}',
    ],
    ...[
      'Asha\u202eiaR',
      'A\u200bs',
      'A\u00ad',
      'A\u2060',
      '\ufeffA',
      'A\u{e0041}',
      'A\u0007',
      'A\u3000B',
    ],
    ...[
      'Win at evil.com',
      'https://a.b',
      'www.evil',
      '<b>Asha</b>',
      'a@b.co',
      'a/b',
      'a\\b',
      'a.b',
    ],
    ...[
      'ｅｖｉｌ．ｃｏｍ',
      'evil\uff0ecom',
      'evil\u3002com',
      'evil.\u200dcom',
      'ev\u200cil\u2024com',
    ],
    ...[
      'evil\ufe0e.com',
      'evil.क्\u200cष',
      'a'.repeat(80),
      'a'.repeat(81),
      '李'.repeat(80),
      '\u{20000}'.repeat(80),
    ],
  ]
  const values = names.map((name, at) => `(${at}, '${name.replaceAll("'", "''")}')`).join(',')
  const answers = sql(
    `select string_agg(private.is_name(name)::int::text, '' order by at) from (values ${values}) as list(at, name)`,
  )
  const allowed = (name: string) => nameField.safeParse(name).data === name
  const different = names.filter((name, at) => allowed(name) !== (answers[at] === '1'))
  expect(different.map((name) => JSON.stringify(name))).toEqual([])
})
