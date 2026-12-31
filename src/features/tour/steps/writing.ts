import type { Step } from '../step'

export const writingSteps = {
  list: [
    {
      at: 'page-buttons',
      title: 'Start something new',
      text: 'It is a draft at first, so take your time. Nobody outside can read it.',
    },
    {
      at: 'post-filters',
      title: 'Where they stand',
      text: 'Show only drafts, for example, or look into the trash.',
    },
    {
      at: 'post-list',
      title: 'Go on writing',
      text: 'Press a title to open it. The three dots on the right have more.',
    },
  ],
  editor: [
    {
      at: 'post-notes',
      title: 'What the reviewer says',
      text: 'Somebody read your text. Their notes stand beside the parts they are about.',
    },
    {
      at: 'post-start',
      title: 'Title and summary',
      text: 'They stand on the card, so say quickly what it is about.',
    },
    {
      at: 'post-text',
      title: 'Just write',
      text: 'Press + or type / to add a picture, a list, code and more. Do you like Markdown? Switch to it at any time.',
    },
    {
      at: 'post-about',
      title: 'Theme and link',
      text: 'The theme helps readers find it. The link follows the title until you change it.',
    },
    {
      at: 'page-buttons',
      title: 'Send it when it is ready',
      text: 'A draft saves itself while you write. Is it on the website already? Then your changes wait until you press “Update the site”.',
    },
  ],
  reviewList: [
    {
      at: 'post-filters',
      title: 'What waits for you',
      text: 'Waiting shows what somebody sent for review.',
    },
    {
      at: 'post-list',
      title: 'Open and read',
      text: 'Press a title to read it and leave notes. The pencil lets you correct it yourself.',
    },
  ],
  review: [
    {
      at: 'review-text',
      title: 'Read it like a visitor',
      text: 'Add a note to the whole text or to one block. The writer sees it at the same place.',
    },
    {
      at: 'review-words',
      title: 'A few kind words',
      text: 'They go into the email to the writer, together with your notes.',
    },
    {
      at: 'review-checks',
      title: 'Before you publish',
      text: 'Three things that are easy to forget.',
    },
    {
      at: 'page-buttons',
      title: 'Your answer',
      text: 'Ask for changes sends it back to the writer. Publish puts it on the website.',
    },
  ],
} satisfies Record<string, readonly Step[]>
