import type { Step } from '../step'

const tabs: Step = {
  at: 'event-tabs',
  title: 'One event, many pages',
  text: 'Everything about this event is behind these buttons, from the first sign-up to the photos.',
}

export const eventSteps = {
  details: [
    tabs,
    {
      at: 'event-details',
      title: 'What, when and where',
      text: 'Start here. The title, the date, the place and one or two sentences about it.',
    },
    {
      at: 'event-text',
      title: 'Tell them more',
      text: 'Write what people will do. You can add headings, lists and pictures.',
    },
    {
      at: 'event-look',
      title: 'How it looks',
      text: 'This is the card in the list of events. It changes while you type.',
    },
    {
      at: 'page-buttons',
      title: 'Save or publish',
      text: 'Nobody outside sees a draft until somebody presses Publish. After that, every save also changes the website.',
    },
  ],
  registration: [
    tabs,
    {
      at: 'sign-up-way',
      title: 'How people sign up',
      text: 'With our own form, with a Google Form, or without any sign-up.',
    },
    {
      at: 'sign-up-times',
      title: 'When, and how many',
      text: 'Choose when sign-up opens and closes. With our form you can also set a limit and a waiting list.',
    },
    {
      at: 'sign-up-now',
      title: 'Right now',
      text: 'What a visitor finds at this moment, and what happens next by itself.',
    },
  ],
  people: [
    tabs,
    {
      at: 'people-list',
      title: 'Who signed up',
      text: 'Search for a name, see if our emails arrived, or take somebody off the list.',
    },
    {
      at: 'event-seats',
      title: 'How full it is',
      text: 'How many seats are taken, and how many people wait for one.',
    },
    {
      at: 'page-buttons',
      title: 'Add or download',
      text: 'When the event is published, you can add a person yourself. When people signed up, you can download the list.',
    },
  ],
  checkIn: [
    {
      at: 'page-buttons',
      title: 'Take it to the door',
      text: 'This opens the page on a phone. More than one phone can check people in at the same time.',
    },
    {
      at: 'scanner',
      title: 'Scan the code',
      text: 'Start the camera and point it at the QR code in their email.',
    },
    {
      at: 'door-list',
      title: 'No code? No problem',
      text: 'Find the name here and check the person in by hand. It also works when the internet is gone, and saves when it is back.',
    },
  ],
  registrations: [
    {
      at: 'event-choice',
      title: 'Pick an event',
      text: 'Published events with our own form are here.',
    },
    {
      at: 'people-list',
      title: 'Who signed up',
      text: 'Search for a name, see if our emails arrived, or take somebody off the list.',
    },
    {
      at: 'event-link',
      title: 'Everything else',
      text: 'Check-in, emails, photos and the rest are on the page of the event.',
    },
  ],
} satisfies Record<string, readonly Step[]>
