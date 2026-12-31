import type { Block, RichText } from '@/lib/blocks'

const heading = (text: string): Block => ({ type: 'heading', text })
const text = (...parts: (string | RichText[number])[]): Block => ({
  type: 'text',
  text: parts.map((part) => (typeof part === 'string' ? { text: part } : part)),
})
const points = (...items: [bold: string, rest: string][]): Block => ({
  type: 'list',
  ordered: false,
  items: items.map(([bold, rest]) => [{ text: bold, bold: true }, { text: ` ${rest}` }]),
})
const contact = { text: 'contact page', link: '/contact' }

/**
 * What /privacy says until the club publishes its own words in the dashboard. Every line is something the site
 * does: the times are the ones of `private.clean_old_data`, so change both together.
 */
export const privacyText: Block[] = [
  text(
    'This page says what the website of KEC IT Club knows about you, why, who sees it and when we delete it. KEC IT Club is a student club of Kathmandu Engineering College.',
  ),
  {
    type: 'note',
    tone: 'info',
    title: 'In short',
    text: 'You can read the whole website without an account. We ask only for what we need, we never sell it, we show no advertising, and we delete it after a fixed time.',
  },

  heading('What we ask for'),
  points(
    [
      'Events.',
      'Your name and email, so that we can keep your seat, send your ticket and remind you. At the door we note that you came.',
    ],
    [
      'Teams in contests.',
      'The team name, the names of the members and the email of the person who registers.',
    ],
    [
      'Joining the club.',
      'Your name, email, mobile number, semester, interests, what you write to us and your CV if you add one. The waiting list takes only your email.',
    ],
    ['Messages.', 'Your name, email and your message.'],
    [
      'News about events.',
      'Only if you tick the box: your name and email, and your phone number, college, class and interests if you choose to give them.',
    ],
    ['Certificates.', 'Your name, the event, the date and the email we send it to.'],
    [
      'Feedback.',
      'Your answers without your name. The team reads them only in groups of at least five, so they cannot see who wrote what.',
    ],
  ),
  text(
    'Some events use a Google Form. Then Google also handles your answers, under its own privacy policy.',
  ),

  heading('What everybody can see'),
  points(
    [
      'Contests with teams.',
      'Team names, scores and matches. In the hackathon also the messages of the commits that your team sends to its repository. Names of members and emails are not shown.',
    ],
    [
      'Certificates.',
      'Whoever types the exact number of a certificate sees its name, event and date. There is no public list.',
    ],
    [
      'Photos.',
      'We publish photos of our events. If you are in one and do not want that, tell us and we take it down.',
    ],
    [
      'Our team and authors.',
      'Names, roles and photos of the club team, and the names of people who write for us.',
    ],
  ),

  heading('Who sees the rest'),
  text(
    'Only club members whose job needs it, such as the people at the door of an event. They log in with their own account and a second step on their phone, and the website keeps a record of changes. AI tools that our team connects to the website get numbers, and no student names, emails or messages from our lists.',
  ),

  heading('Companies that work for us'),
  text('These companies run parts of the website for us and handle data only for that:'),
  points(
    ['Vercel', 'runs the website.'],
    ['Supabase', 'keeps the database, on servers in Mumbai, India.'],
    ['Resend and Google', 'deliver our emails.'],
    ['Cloudflare', 'checks that a form is sent by a person and not by a program.'],
    ['Cloudinary', 'keeps photos.'],
  ),
  text(
    'Some of them work outside Nepal, so your data can be handled in other countries. Links to Discord, Google Maps and other websites leave our site, and their own rules apply there.',
  ),

  heading('Cookies and your device'),
  text(
    'We use no advertising and no tracking. Your browser keeps a few small things for us: light or dark theme, which notices you have closed, and the code of your Dristi team. Club staff also get a cookie that keeps them logged in. To stop misuse we count how often a form is sent from one internet address. We store that address only in a scrambled form, for about two days.',
  ),

  heading('How long we keep it'),
  points(
    ['Event sign-ups and team members:', '12 months after the event.'],
    ['Messages to us:', '6 months.'],
    [
      'Requests to join:',
      '6 months if we said no, 12 months if we said yes. Your CV goes with them.',
    ],
    ['Waiting list for joining:', '30 days after we told you that joining is open.'],
    [
      'News about events:',
      '2 years after the last time you signed up or said yes yourself, or until you leave. Then we keep only a scrambled form of your email, so that nobody adds you again.',
    ],
    [
      'Certificates:',
      'we delete your email and the PDF after 12 months. The number, name, event and date stay, so the certificate can still be checked.',
    ],
    ['Feedback:', 'the answers stay, without a name.'],
    ['Records of emails we sent:', '90 days.'],
    ['Records of what our staff changed:', '24 months.'],
  ),

  heading('What you can ask for'),
  text(
    'You can ask what we know about you, have it corrected or have it deleted. It costs nothing. Write to us on the ',
    contact,
    ' from the email address you used. We may ask you to confirm that the address is yours, and we answer within a week.',
  ),
  text(
    'You can give back a seat with the link in the email about your event, and leave the news with one press in any of those emails.',
  ),
  text(
    'When you ask us to take down a photo and we remove it, it is gone from our site within an hour. A phone or computer that already showed it can keep its own copy for up to 30 days.',
  ),

  heading('Changes'),
  text(
    'When we change how we handle your data, we change this page. If something here is not clear, ask us on the ',
    contact,
    '.',
  ),
]
