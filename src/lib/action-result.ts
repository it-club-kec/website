export type Problem =
  | 'login'
  | 'second_step'
  | 'not_allowed'
  | 'invalid'
  | 'too_many'
  | 'changed'
  | 'refused'
  | 'failed'

export type ActionResult<Data> =
  | { ok: true; data: Data }
  | { ok: false; problem: Problem; message: string; fields?: Record<string, string> }

const messages: Record<Problem, string> = {
  login: 'You are logged out. Log in and try again.',
  second_step: 'Your login needs its second step first. Load this page again to do it.',
  not_allowed: 'Your role cannot do this. Ask an admin.',
  invalid: 'Check the marked fields.',
  too_many: 'Too many tries. Wait a few minutes and try again.',
  changed: 'Someone else changed this while you were editing. Load it again to see their version.',
  refused: 'This is not possible right now.',
  failed: 'That did not work. Try again in a minute. Nothing you typed is lost.',
}

/** Throw this inside an action when the person should know why it did not work. */
export class ActionProblem extends Error {
  readonly problem: Problem
  readonly fields?: Record<string, string>
  constructor(problem: Problem, message?: string, fields?: Record<string, string>) {
    super(message ?? messages[problem])
    this.name = 'ActionProblem'
    this.problem = problem
    this.fields = fields
  }
}
