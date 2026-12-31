import type { ReactNode } from 'react'
import { pages } from '@/components/layout/nav'
import { ExternalLink, TextLink } from '@/components/link'
import { Questions } from '@/components/layout/questions'
import { formatDay } from '@/lib/time'
import type { Festival } from './queries'
import { festivalStage } from './stage'

function whenIsIt(festival: Festival | null, now: number) {
  if (!festival) return 'Nothing is decided. If there is news, Discord has it first.'
  const stage = festivalStage({ ...festival.event, arenas: festival.arenas }, now)
  const day = (at: number) => formatDay(new Date(at).toISOString())
  if (stage.is === 'before')
    return `It opens on ${day(stage.startsAt)}. The countdown is at the top of this page.`
  if (stage.is === 'over')
    return `The last one ended on ${day(stage.endsAt)}. We say the next date on Discord first.`
  return 'It is on now. Look at the plan on this page to see what comes next.'
}

/** Only what is true for every Dristi, apart from the date and the place, which come from the festival we show. */
export function Faq({
  festival,
  discordUrl,
  now,
}: {
  festival: Festival | null
  discordUrl: string
  now: number
}) {
  const place = festival && !festival.isSecret && festival.event.place
  const questions: [string, ReactNode][] = [
    ['When is Dristi?', whenIsIt(festival, now)],
    ...(festival
      ? [
          [
            'Where is it?',
            place ? `${place}.` : 'We say the place together with the date and the events.',
          ] as [string, ReactNode],
        ]
      : []),
    [
      'Do I need to know how to code?',
      'No. There are games, project demos and the events of other clubs too. You can also come only to look around.',
    ],
    [
      'How do I register?',
      'When sign-up is open, this page shows the button “Register a team”. One person fills in the form for the whole team. You do not need an account.',
    ],
    [
      'Can I take part alone?',
      'Yes. A team can be one person. If you want a team, ask on Discord.',
    ],
    [
      'What is the team code for?',
      'You get it when you register. It shows your place on the boards, and in the CTF you need it to send a flag. We show it only once, so copy it and give it to nobody outside your team.',
    ],
    [
      'Which games are there?',
      'Often FIFA, Valorant, CS, PUBG, Free Fire or Mobile Legends. It changes every time, so look at the page of the games.',
    ],
    [
      'What is Capture the Flag?',
      'A contest with security puzzles. Each one hides a short text, the flag. Send it in and your team gets the points.',
    ],
    [
      'Can I follow the scores from home?',
      'Yes. While an event is on, its board on this website changes by itself.',
    ],
    [
      'I have another question.',
      <>
        <TextLink look="inline" href={pages.contact.href}>
          Write to us
        </TextLink>{' '}
        or ask on{' '}
        <ExternalLink look="inline" href={discordUrl}>
          Discord
        </ExternalLink>
        .
      </>,
    ],
  ]
  return <Questions id="faq" questions={questions} />
}
