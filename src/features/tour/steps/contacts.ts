import type { Step } from '../step'

export const contactSteps = {
  list: [
    {
      at: 'contact-groups',
      title: 'Who wants what',
      text: 'Everybody here said yes to news. These buttons show a part of the list.',
    },
    {
      at: 'contact-list',
      title: 'Find a person',
      text: 'Search for a name, an email, a college or a class. Press a name to see more.',
    },
    {
      at: 'page-buttons',
      title: 'Import and invite',
      text: 'Bring in a list from an earlier event, or write to people about the next one.',
    },
  ],
  import: [
    {
      at: 'import-file',
      title: 'Your list',
      text: 'Only people who said yes. Choose a file, or copy the rows from a sheet and paste them. Nothing is added yet.',
    },
    {
      at: 'import-agreed',
      title: 'Only with a yes',
      text: 'Tick this only when these people agreed to hear from the club.',
    },
    {
      at: 'import-found',
      title: 'Check it first',
      text: 'We show what we found, and rows that need a look. Correct them or leave them out.',
    },
    {
      at: 'import-buttons',
      title: 'Add them',
      text: 'People come on the list when you press this button, not before.',
    },
  ],
  invite: [
    {
      at: 'invite-event',
      title: 'Which event',
      text: 'One invitation is about one event that is still to come.',
    },
    {
      at: 'invite-people',
      title: 'Who gets it',
      text: 'People who already have an invitation to this event do not get a second one.',
    },
    {
      at: 'invite-words',
      title: 'Your words',
      text: 'Write a subject and a few friendly sentences. We add the date, the place and a button.',
    },
    {
      at: 'invite-buttons',
      title: 'Look before you send',
      text: 'See the email or send yourself a test first. We ask you once more before it goes to everybody.',
    },
  ],
} satisfies Record<string, readonly Step[]>
