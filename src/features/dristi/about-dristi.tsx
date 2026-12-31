import { Yak } from '@/components/art/yak'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { Reveal } from '@/components/motion/reveal'
import { cx } from '@/lib/cx'
import { arenaLooks } from './arena-card'

/** All of them have a color, mixed so that two alike are never side by side or below each other on a computer. */
const ours: { icon: IconName; title: string; text: string; look: string }[] = [
  {
    ...{ icon: arenaLooks.hackathon.icon, title: 'Hackathon', look: arenaLooks.hackathon.box },
    text: 'Build something that works, with a team and against the clock.',
  },
  {
    ...{ icon: arenaLooks.games.icon, title: 'Games', look: arenaLooks.games.box },
    text: 'FIFA, Valorant, CS, PUBG, Free Fire, Mobile Legends and others.',
  },
  {
    ...{ icon: arenaLooks.ctf.icon, title: 'Capture the Flag', look: arenaLooks.ctf.box },
    text: 'Solve security puzzles and find the hidden flags.',
  },
  {
    ...{ icon: 'code', title: 'Rapid coding', look: arenaLooks.games.box },
    text: 'Short problems and very little time to solve them.',
  },
  {
    ...{ icon: 'terminal', title: 'Typing challenge', look: arenaLooks.ctf.box },
    text: 'Fast fingers, few mistakes.',
  },
  {
    ...{ icon: 'lightbulb', title: 'Project demos', look: arenaLooks.hackathon.box },
    text: 'See great projects that the club made or helped to make.',
  },
]

const expect: { icon: IconName; title: string; text: string }[] = [
  {
    ...{ icon: 'hub', title: 'Many clubs, one festival' },
    text: 'Every club brings its own events, so there is more to see than code.',
  },
  {
    ...{ icon: 'group', title: 'Take part or look around' },
    text: 'Join a contest, or come to see what others built.',
  },
  {
    ...{ icon: 'refresh', title: 'Different every time' },
    text: 'Not everything here happens each time, so no two are the same.',
  },
]

const steps: [title: string, text: string][] = [
  ['Pick an event', 'Every event has its own page with its day, its rules and its plan.'],
  ['Register your team', 'One person fills in the form for everybody. Nobody needs an account.'],
  ['Keep your team code', 'It shows your place on the boards, and the CTF asks for it.'],
  ['Play and watch the board', 'The scores change on this website while an event is on.'],
]

/** For people who hear of Dristi for the first time. True for every edition, so it names no date. */
export function AboutDristi() {
  return (
    <div id="about" className="scroll-mt-20 outline-none">
      <Reveal>
        <section className="page-width flex items-end justify-between gap-10 pt-(--kec-layout-section)">
          <div className="grid max-w-190 grid-cols-1 gap-6 pb-(--kec-layout-section)">
            <h2 className="type-heading-xl">What is Dristi?</h2>
            <p className="type-body-lg text-muted">
              Dristi is where the clubs of Kathmandu Engineering College come together. Each club
              runs its own events. IT Club brings contests, games and projects.
            </p>
          </div>
          <Yak pose="announcing" className="-mb-1 w-44 shrink-0 max-tablet:hidden desktop:w-56" />
        </section>
      </Reveal>
      <Reveal className="bg-subtle">
        <section className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
          <h2 className="type-heading-xl">What IT Club brings</h2>
          <ul className="grid grid-cols-1 gap-4 tablet:grid-cols-2 tablet:gap-6 desktop:grid-cols-3">
            {ours.map(({ icon, title, text, look }) => (
              <li
                key={title}
                data-theme="light"
                // The words start at the same height in every card, also when one has an extra line.
                className={cx(
                  'grid grid-cols-1 content-start gap-4 p-6 text-on-brand tablet:min-h-55 tablet:gap-14',
                  look,
                )}
              >
                <Icon name={icon} className="size-10" />
                <div className="grid grid-cols-1 gap-1">
                  <h3 className="type-heading-md">{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </Reveal>
      <Reveal>
        <section className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
          <h2 className="type-heading-xl">What you can expect</h2>
          <ul className="grid grid-cols-1 gap-6 desktop:grid-cols-3">
            {expect.map(({ icon, title, text }) => (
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
      <Reveal className="bg-subtle">
        <section className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
          <h2 className="type-heading-xl">How taking part works</h2>
          <ol className="grid grid-cols-1 gap-6 tablet:grid-cols-2 desktop:grid-cols-4">
            {steps.map(([title, text], n) => (
              <li key={title} className="grid grid-cols-1 content-start gap-2">
                <span aria-hidden="true" className="type-display-xl text-(--kec-fg-accent)">
                  {n + 1}
                </span>
                <h3 className="type-heading-sm">{title}</h3>
                <p className="text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </Reveal>
    </div>
  )
}
