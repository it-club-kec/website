import type { ActionResult } from '@/lib/action-result'
import { logIn, logInWithApp, makePerson } from './people'
import { browser } from './request'

/** Everybody who may not use these actions, with what they get. Leaves nobody logged in. */
export async function refusals(work: () => Promise<ActionResult<unknown>[]>) {
  const people = [
    { who: null, problem: 'login' },
    { who: await makePerson(null), problem: 'not_allowed' },
    { who: await makePerson('writer'), problem: 'not_allowed' },
    { who: await makePerson('maintainer', 'disabled'), problem: 'not_allowed' },
    { who: await makePerson('admin'), problem: 'second_step' },
  ]
  const answers: { wanted: string; got: string }[] = []
  for (const { who, problem } of people) {
    browser.cookies.clear()
    if (who) await (problem === 'second_step' ? logIn : logInWithApp)(who)
    for (const answer of await work()) {
      answers.push({ wanted: problem, got: answer.ok ? 'done' : answer.problem })
    }
  }
  browser.cookies.clear()
  return answers.filter(({ wanted, got }) => wanted !== got)
}

export const logInAsAdmin = async () => logInWithApp(await makePerson('admin'))
