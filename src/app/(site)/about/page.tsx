import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { WatchingYak } from '@/components/art/watching-yak'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import {
  CardArrow,
  cardBase,
  CardLink,
  CardPicture,
  cardSpace,
  HoverLine,
} from '@/components/cards/card'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { pages } from '@/components/layout/nav'
import { PageTop } from '@/components/layout/page-top'
import { Questions } from '@/components/layout/questions'
import { SectionHeading } from '@/components/layout/section-heading'
import { Reveal } from '@/components/motion/reveal'
import { dristiEditions } from '@/features/dristi/queries'
import { eventsHeld } from '@/features/events/queries'
import { JoinBand } from '@/features/joining/join-band'
import { teamSize } from '@/features/people/queries'
import { cx } from '@/lib/cx'
import { drawnCover } from '@/lib/picture'

export const metadata = pageMetadata(publicPages.about)

const work = [
  {
    ...{ cover: 'live-coding-color', title: 'Workshops' },
    text: 'We take one topic and build something small with it, step by step. You go home with something that works.',
  },
  {
    ...{ cover: 'hackathon-black', title: 'Hackathons' },
    text: 'A team, an idea and a clock. You plan it, build it and show it to everyone at the end.',
  },
  {
    ...{ cover: 'ctf-color', title: 'Capture the Flag' },
    text: 'Security puzzles with hidden flags. You learn how things break, and how to protect them.',
  },
  {
    ...{ cover: 'games-black', title: 'Game contests' },
    text: 'FIFA, Valorant, PUBG, Mobile Legends and others. Come to play, or come to cheer.',
  },
  {
    ...{ cover: 'sports-day-color', title: 'Typing and rapid coding' },
    text: 'Short rounds against the clock. Fast fingers help, and so does a calm head.',
  },
  {
    ...{ cover: 'project-demo-black', title: 'Projects' },
    text: 'We build real things together and show them to others. This website is one of them.',
  },
]

const ways: { icon: IconName; title: string; text: string }[] = [
  {
    ...{ icon: 'code', title: 'Make it, then understand it' },
    text: 'We start with something you can try. The theory is easier once you have seen it work.',
  },
  {
    ...{ icon: 'handshake', title: 'Help the person next to you' },
    text: 'Everyone here was a beginner once. Explaining something is also a good way to learn it.',
  },
  {
    ...{ icon: 'rocket-launch', title: 'Show what you made' },
    text: 'It does not have to be finished or perfect. Show it, hear what others think and go on.',
  },
]

const questions: [string, string][] = [
  [
    'What is KEC IT Club?',
    'The IT club of Kathmandu Engineering College in Kathmandu, Nepal. We run workshops, hackathons, CTF, game contests and projects. Students plan and run all of it.',
  ],
  [
    'Who can join?',
    'Students of Kathmandu Engineering College, from the first semester to the last. Beginners are welcome.',
  ],
  [
    'Do I need to know how to code?',
    'No. Everyone here was a beginner once. Bring a laptop and a question, and somebody will sit down with you.',
  ],
  [
    'How do I join?',
    'Fill in the short form on the page “Join the club”. When joining is closed, leave your email there and we tell you when it opens.',
  ],
  [
    'What is Dristi?',
    'The festival where the clubs of the college come together. IT Club brings the hackathon, the CTF, the games and the project demos.',
  ],
  [
    'Where do I hear about new events?',
    'On the page “Events” and on our Discord. You can also add all events to your own calendar.',
  ],
]

const section = 'page-width grid grid-cols-1 gap-8 section-space tablet:gap-10'

export default async function AboutPage() {
  const [team, editions, events] = await Promise.all([teamSize(), dristiEditions(), eventsHeld()])
  const facts = [
    { number: team, label: team === 1 ? 'person on the team' : 'people on the team' },
    { number: editions, label: editions === 1 ? 'Dristi edition' : 'Dristi editions' },
    { number: events, label: events === 1 ? 'workshop or event' : 'workshops and events' },
    { number: work.length, label: 'kinds of things we do' },
  ].filter(({ number }) => number > 0)
  return (
    <>
      <PageTop
        tone="dark"
        title="We learn by making things"
        intro="KEC IT Club is where students of Kathmandu Engineering College build, compete and learn together."
        aside={
          <WatchingYak className="-mb-0.5 w-44.5 shrink-0 tablet:-mb-1 tablet:w-58 desktop:-mb-1.5 desktop:w-84.5" />
        }
        below={
          <ul className="grid grid-cols-2 gap-4 tablet:auto-cols-fr tablet:grid-flow-col tablet:grid-cols-none tablet:gap-6">
            {facts.map(({ number, label }) => (
              <li
                key={label}
                className="grid grid-cols-1 content-start gap-1 border-t-2 border-strong pt-4"
              >
                <span className="type-heading-xl">{number}</span>{' '}
                <span className="type-body-md text-muted">{label}</span>
              </li>
            ))}
          </ul>
        }
      />

      <Reveal className="bg-subtle">
        <section className="page-width grid grid-cols-1 gap-6 section-space desktop:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] desktop:gap-20">
          <h2 className="type-heading-xl">Run by students, for students</h2>
          <div className="grid grid-cols-1 gap-6 type-body-lg">
            <p>
              Classes teach how things work. The club is where you use them. We meet to write code,
              design, solve puzzles and play, and to try things that no exam asks for.
            </p>
            <p className="text-muted">
              Students plan every event, teach the workshops and build the tools we use. You do not
              need to know how to code to start. Bring a laptop and a question, and somebody will
              sit down with you.
            </p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className={section}>
          <SectionHeading
            title="What we do"
            link={{ label: 'All events', href: pages.events.href }}
          />
          <ul className="grid grid-cols-1 gap-4 tablet:grid-cols-2 tablet:gap-6 desktop:grid-cols-3">
            {work.map(({ cover, title, text }) => (
              <li key={title} className="grid">
                <article
                  className={cx(
                    cardBase,
                    'group relative flex flex-col border border-default bg-surface transition-colors duration-hover hover:border-strong',
                  )}
                >
                  <CardPicture picture={drawnCover(cover)} />
                  <div className={cx('grid grid-cols-1 gap-2', cardSpace)}>
                    <h3 className="type-heading-md">{title}</h3>
                    <p className="text-muted">{text}</p>
                  </div>
                  <HoverLine />
                </article>
              </li>
            ))}
            <li className="grid tablet:col-span-full">
              <article
                data-theme="light"
                className={cx(
                  cardBase,
                  'group relative flex justify-between gap-6 overflow-hidden bg-accent text-on-brand transition-[scale] duration-hover active:scale-99 active:duration-press motion-reduce:active:scale-100',
                )}
              >
                <div className="flex min-w-0 grow flex-col items-start justify-center gap-5 p-[min(1.5rem,7.5vw)] tablet:p-10">
                  <div className="grid grid-cols-1 gap-2">
                    <h3 className="type-heading-lg tablet:type-heading-xl">
                      <CardLink href={pages.contact.href}>
                        Plus whatever pops into our heads next
                      </CardLink>
                    </h3>
                    <p className="max-w-150 type-body-lg">
                      Robots? A bug hunt at midnight? A quiz about memes? If it sounds fun and has a
                      plug, we are probably in. Bring your idea. The stranger, the better.
                    </p>
                  </div>
                  <span aria-hidden="true" className="inline-flex items-center gap-2 type-label-lg">
                    Tell us your idea
                    <CardArrow />
                  </span>
                </div>
                <Yak
                  pose="surprised"
                  className="mt-6 mr-10 -mb-1 w-40 shrink-0 self-end transition-[translate] duration-reveal max-tablet:hidden motion-safe:group-hover:-translate-y-3 desktop:mr-20 desktop:w-52"
                />
                {/* Volt also in the light theme, where the usual line is dark and would be lost on a dark page. */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 origin-left scale-x-0 bg-(--kec-volt-500) transition-[scale] duration-card group-hover:scale-x-100 motion-reduce:transition-none"
                />
              </article>
            </li>
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <section data-theme="dark" className="overflow-clip bg-surface text-default">
          <div className="page-width flex items-end justify-between gap-10">
            <div className="grid max-w-170 grid-cols-1 justify-items-start gap-6 section-space">
              <h2 className="type-heading-xl">Dristi, our biggest days</h2>
              <p className="type-body-lg text-muted">
                At Dristi the clubs of the college come together, and each one brings its own
                events. Ours are the hackathon, the CTF, the games and the project demos.
              </p>
              <ButtonLink href={pages.dristi.href} variant="secondary" iconAfter="arrow-forward">
                What Dristi is
              </ButtonLink>
            </div>
            <Yak
              pose="announcing"
              className="-mb-1.5 w-52 shrink-0 max-tablet:hidden desktop:w-72"
            />
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className={section}>
          <SectionHeading title="How we work" />
          <ul className="grid grid-cols-1 gap-6 desktop:grid-cols-3">
            {ways.map(({ icon, title, text }) => (
              <li
                key={title}
                className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t-2 border-strong pt-4"
              >
                <Icon name={icon} size="lg" className="mt-1" />
                <div className="grid grid-cols-1 content-start gap-1">
                  <h3 className="type-heading-sm">{title}</h3>
                  <p className="text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </Reveal>

      <Questions band questions={questions} />

      <JoinBand
        title="Come and make something"
        text="Joining takes two minutes. Beginners are welcome."
      />
    </>
  )
}
