import type { Step } from '../step'

export const certificateSteps = {
  list: [
    {
      at: 'page-buttons',
      title: 'Start here',
      text: 'New certificates takes you through four small steps. Nothing is sent before the last one.',
    },
    {
      at: 'certificates-missing',
      title: 'Still to do',
      text: 'These events are over and people came, but nobody got a certificate yet.',
    },
    {
      at: 'certificate-groups',
      title: 'Your groups',
      text: 'One group is everybody who gets the same certificate. Open it to see who got theirs.',
    },
  ],
  design: [
    {
      at: 'certificate-steps',
      title: 'Four small steps',
      text: 'Pick a design, write the details, add the names, then check and send. You can go back at any time before the approval.',
    },
    {
      at: 'certificate-designs',
      title: 'Pick a design',
      text: 'Press the one you like. You can still change it later, before the approval.',
    },
  ],
  details: [
    {
      at: 'certificate-kind',
      title: 'What is it for?',
      text: 'An event, or something else. The fields below change with it.',
    },
    {
      at: 'certificate-words',
      title: 'What it says',
      text: 'The date and the sentence are printed on every certificate of this group.',
    },
    {
      at: 'certificate-signatures',
      title: 'Who signs',
      text: 'Choose 1 to 3 people. Their signatures appear only after an admin approves.',
    },
    {
      at: 'certificate-preview',
      title: 'See it at once',
      text: 'The picture follows what you write.',
    },
  ],
  people: [
    {
      at: 'certificate-names',
      title: 'Add the names',
      text: 'Upload a list or type one name. For an event you can also take everybody who was checked in.',
    },
    {
      at: 'certificate-people',
      title: 'Look at the list',
      text: 'We tell you when an email is missing or a name cannot be printed. Correct it before you go on.',
    },
  ],
  check: [
    {
      at: 'certificate-email',
      title: 'The email',
      text: 'Everybody gets these words together with their own certificate.',
    },
    {
      at: 'certificate-test',
      title: 'Test it first',
      text: 'Send one to yourself and open the PDF. If it looks right, tick the box. When you change the words, you need a new test.',
    },
    {
      at: 'certificate-preview',
      title: 'Look at the names',
      text: 'Go through the certificates one by one. A very long name is easy to spot here.',
    },
    {
      at: 'certificate-approval',
      title: 'An admin approves',
      text: 'An admin approves the group with their password. Only then the signatures go on.',
    },
  ],
} satisfies Record<string, readonly Step[]>
