import type { Step } from '../step'

export const peopleSteps = {
  list: [
    {
      at: 'people-asking',
      title: 'They want to help',
      text: 'These people asked for access. Approve only somebody you know.',
    },
    {
      at: 'people-accounts',
      title: 'Everybody with an account',
      text: 'See what each person is and when they were last here. The pencil opens their rights.',
    },
    {
      at: 'people-invite',
      title: 'Invite somebody',
      text: 'They get an email with a link and choose their own password.',
    },
  ],
  rights: [
    {
      at: 'person-role',
      title: 'First the role',
      text: 'A role ticks what most people in it need.',
    },
    {
      at: 'person-ticks',
      title: 'Then single rights',
      text: 'Add or take away one thing for this person only. Do not forget to save.',
    },
    {
      at: 'person-account',
      title: 'The account',
      text: 'Switch it off when somebody leaves the team. You can switch it on again later.',
    },
  ],
} satisfies Record<string, readonly Step[]>
