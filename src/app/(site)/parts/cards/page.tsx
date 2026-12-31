import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { coverKeys, coverTopics } from '@/components/art/cover-keys'
import { WatchingYak } from '@/components/art/watching-yak'
import { Yak, yakPoses } from '@/components/art/yak'
import { YakPortrait, yakTones } from '@/components/art/yak-portrait'
import {
  clothesColors,
  clothesKinds,
  extras,
  faces,
  glassesKinds,
  hairColors,
  hairs,
  plainYak,
} from '@/components/art/yak-style'
import { ButtonLink } from '@/components/button'
import { AlbumCard } from '@/components/cards/album-card'
import { DiscordBand } from '@/components/cards/discord-band'
import { EmptySection, type EmptyKind } from '@/components/cards/empty-section'
import { EventCard, EventRow } from '@/components/cards/event-card'
import { HomeStrip } from '@/components/cards/home-strip'
import { LiveBadge } from '@/components/cards/live-badge'
import { MemberCard, TeamCard } from '@/components/cards/member-cards'
import { PartnerStrip } from '@/components/cards/partner-strip'
import { BlogCard, GuideCard, GuideRow } from '@/components/cards/post-cards'
import { RegistrationStatus } from '@/components/cards/registration-status'
import type { Member } from '@/features/people/person'
import type { PostSummary } from '@/features/posts/post'
import { Mark } from '@/components/layout/logo'
import { SectionHeading } from '@/components/layout/section-heading'
import { HomeOpening } from '@/components/motion/home-opening'
import { opening } from '@/components/motion/opening'
import { Reveal } from '@/components/motion/reveal'
import { ScrollCue } from '@/components/motion/scroll-cue'
import { CountOrWords } from '@/features/dristi/countdown'
import { cx } from '@/lib/cx'
import { madeAt } from '@/lib/made-at'
import { drawnCover } from '@/lib/picture'

export const metadata: Metadata = { title: 'Cards and artwork', robots: { index: false } }

const discord = 'https://discord.com'

const events = [
  {
    slug: 'winter-hackathon',
    title: 'Made-up Hackathon',
    kind: 'hackathon',
    place: 'Main hall',
    startsAt: '2027-01-24T04:15:00Z',
    endsAt: '2027-01-24T07:15:00Z',
    cover: drawnCover('hackathon-color'),
  },
  {
    slug: 'test-ctf',
    title: 'A capture the flag with a much longer name than the others',
    kind: 'ctf',
    place: 'Computer lab, second floor of the new block',
    startsAt: '2027-01-25T05:15:00Z',
    endsAt: '2027-01-26T11:15:00Z',
    cover: drawnCover('ctf-color'),
  },
  {
    slug: 'games-day',
    title: 'Game night',
    kind: 'games',
    place: '',
    startsAt: '2027-02-03T06:15:00Z',
    endsAt: '2027-02-03T09:15:00Z',
    cover: drawnCover('games-black'),
  },
] as const

const posts: PostSummary[] = [
  ['your-first-ctf', 'Your first CTF', 'Find a flag, then submit it.', 'beginner', 'ctf-black'],
  [
    'git-in-ten-minutes',
    'Git in ten minutes',
    'Save your work, go back when something breaks, and share it with a team without losing a line.',
    'how-to',
    'git-and-github-color',
  ],
  ['our-talk-show', 'What we learned from a talk show', 'Five notes.', 'story', 'talk-show-color'],
].map(([slug = '', title = '', summary = '', theme = '', cover = '']) => ({
  slug,
  title,
  summary,
  theme,
  level: 'beginner',
  id: 1,
  readingMinutes: 6,
  author: 'Asha Example',
  isByCommunity: true,
  publishedAt: '2026-11-14T06:00:00Z',
  changedAt: '2026-11-14T06:00:00Z',
  cover: drawnCover(cover),
}))

const link = 'https://example.com'
const members: Member[] = [
  {
    id: 1,
    name: 'Asha Example',
    title: 'President',
    quote: 'Bring a laptop and a question.',
    group: 'Committee',
    yak: { ...plainYak, hair: 'waves', clothes: 'jacket', lashes: true },
    photo: null,
    links: { github: link, linkedin: link, email: 'asha@example.com' },
  },
  {
    id: 2,
    name: 'Bikash Sample',
    title: 'Vice President',
    quote: null,
    group: 'Committee',
    yak: { ...plainYak, clothesColor: 'black', extra: 'headphones' },
    photo: null,
    links: { github: link, linkedin: null, email: null },
  },
  {
    id: 3,
    name: 'Charu Placeholder-Withaverylongname',
    title: 'Secretary',
    quote: null,
    group: 'Committee',
    yak: { ...plainYak, hair: 'curly', face: 'grin', clothes: 't-shirt', clothesColor: 'orange' },
    photo: null,
    links: { github: null, linkedin: null, email: null },
  },
  {
    id: 4,
    name: 'Dipen Testing',
    title: 'Design lead',
    quote: null,
    group: 'Committee',
    yak: { ...plainYak, clothes: 'shirt', extra: 'dhaka-topi' },
    photo: { src: '/art/covers/photo-walk-color.svg' },
    links: { github: link, linkedin: link, email: 'dipen@example.com' },
  },
]

// Addresses that tests/replay knows, for the events above too: the browser may ask for a page as soon as its card is in view.
const albums = [
  {
    slug: 'talk-night',
    title: 'Talk night',
    heldOn: '2026-11-14',
    kind: null,
    photoCount: 24,
    cover: drawnCover('talk-color'),
  },
  {
    slug: 'summer-games',
    title: 'Hike',
    heldOn: '2026-10-02',
    kind: null,
    photoCount: 1,
    cover: drawnCover('hike-black'),
  },
  {
    slug: 'no-such-thing',
    title: 'Farewell',
    heldOn: '2026-09-20',
    kind: null,
    photoCount: 0,
    cover: null,
  },
]

const partners = ['north', 'blue', 'paper'].map((name) => ({
  name: `Made-up partner ${name}`,
  logo: { ...drawnCover(`${name === 'blue' ? 'cloud' : 'website'}-color`), alt: '' },
}))

/** Every part once with each color, and every hair with each thing that covers it. */
const yaks = [
  ...hairs.flatMap(({ value: hair }) => [
    ...hairColors.map(({ value: hairColor }) => ({ ...plainYak, hair, hairColor })),
    ...extras.slice(1).map(({ value: extra }) => ({ ...plainYak, hair, extra })),
  ]),
  ...clothesKinds.flatMap(({ value: clothes }) =>
    clothesColors.map(({ value: clothesColor }) => ({ ...plainYak, clothes, clothesColor })),
  ),
  ...faces.flatMap(({ value: face }) => [
    { ...plainYak, face },
    { ...plainYak, face, lashes: true },
    ...glassesKinds.slice(1).map(({ value: glasses }) => ({ ...plainYak, face, glasses })),
  ]),
]
const empty: EmptyKind[] = ['events', 'guides', 'blog', 'gallery', 'scores', 'challenges']
const three = 'grid gap-6 tablet:grid-cols-2 desktop:grid-cols-3'

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Reveal>
      <section className="page-width grid grid-cols-1 gap-8 py-12">
        <SectionHeading title={title} />
        {children}
      </section>
    </Reveal>
  )
}

export default async function CardsPage() {
  const now = await madeAt()
  return (
    <>
      <HomeOpening>
        <section
          data-theme="dark"
          className="relative overflow-clip bg-canvas text-default desktop:h-180"
        >
          <Mark
            main="fill-(--kec-bg-brand)"
            accent="fill-(--kec-bg-brand)"
            className={cx('absolute top-0 right-0 hidden h-215 desktop:block', opening.mark)}
          />
          <div className="relative page-width grid grid-cols-1 justify-items-start gap-6 pt-12 pb-60 tablet:pb-12 desktop:pt-30">
            <h1 className={cx('type-display-xl', opening.headline)}>
              Cards
              <br />
              and artwork.
            </h1>
            <p className={cx('max-w-110 type-body-lg text-muted', opening.text)}>
              Everything here is made up, for checking the parts next to the design.
            </p>
            <div className={opening.actions}>
              <ButtonLink href="/parts">See the small parts</ButtonLink>
            </div>
            <div className={opening.cue}>
              <ScrollCue to="covers" />
            </div>
          </div>
          <div className="absolute right-5 bottom-0 desktop:right-70">
            <div className={opening.yak}>
              <WatchingYak className="w-42 tablet:w-68.5 desktop:w-100" />
            </div>
          </div>
        </section>
      </HomeOpening>
      <div id="covers">
        <HomeStrip
          label="Next"
          text="Made-up Hackathon starts on 24 January. Three days, three events."
          shortText="Hackathon, 24 January"
          link={{ label: 'Open event', href: '/events' }}
        />
      </div>

      <Part title="Event cards">
        <div className={three}>
          {events.map((event) => (
            <EventCard key={event.slug} event={event} />
          ))}
        </div>
        <div>
          {events.map((event) => (
            <EventRow key={event.slug} event={event} />
          ))}
        </div>
      </Part>

      <Part title="Guides">
        <div className={three}>
          {posts.map((post) => (
            <GuideCard key={post.slug} post={post} />
          ))}
        </div>
        <div className="grid gap-4 tablet:max-w-87.5">
          {posts.map((post) => (
            <GuideRow key={post.slug} post={post} />
          ))}
        </div>
      </Part>

      <Part title="Blog">
        <div className={three}>
          {posts.map((post) => (
            <BlogCard key={post.slug} post={post} />
          ))}
        </div>
      </Part>

      <Part title="Team">
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 tablet:gap-x-6 desktop:grid-cols-4">
          {members.map((member, index) => (
            <TeamCard key={member.name} member={member} tone={yakTones[index % yakTones.length]} />
          ))}
        </div>
        <div className="grid gap-6 tablet:grid-cols-2 desktop:grid-cols-4">
          {members.map((member) => (
            <MemberCard key={member.name} member={member} />
          ))}
        </div>
      </Part>

      <Part title="Albums">
        <div className={three}>
          {albums.map((album) => (
            <AlbumCard key={album.slug} album={album} />
          ))}
        </div>
      </Part>

      <Part title="Home strip">
        <p>
          <LiveBadge>Live</LiveBadge>
        </p>
      </Part>
      <div className="grid gap-4">
        <HomeStrip
          label="Closes in 3 days"
          shortLabel="3 days left"
          text="Registration for Build your first website is open. 12 seats left."
          shortText="12 seats left"
          link={{ label: 'Save a seat', href: '/events' }}
        />
        <HomeStrip
          label="Live"
          text="The capture the flag is on now. Watch the scores move."
          shortText="The CTF is on"
          link={{ label: 'See scores', href: '/events' }}
        />
        <HomeStrip
          label="News"
          text="Photos from the last talk night are up."
          shortText="Talk night photos are up"
          link={{ label: 'See photos', href: '/gallery' }}
        />
        <HomeStrip
          text="No event on the calendar right now. Join our Discord to hear about new ones."
          shortText="No event right now"
          link={{ label: 'Join Discord', href: discord }}
        />
      </div>

      <Part title="Registration">
        <div className={three}>
          <RegistrationStatus
            state="opens-later"
            title="Opens 1 February, 10:00"
            message="Add your email and we tell you when it opens."
          />
          <RegistrationStatus
            state="open"
            title="Closes 12 February, 17:00"
            message="Or when all 40 seats are taken."
            seats={{ taken: 28, limit: 40 }}
          />
          <RegistrationStatus
            state="closes-soon"
            label="3 hours left"
            title="Closes today, 17:00"
            message="After that the form closes by itself."
          />
          <RegistrationStatus
            state="full"
            title="All 40 seats are taken"
            message="Join the waiting list. If a seat opens, we email you."
            seats={{ taken: 40, limit: 40 }}
          />
          <RegistrationStatus
            state="closed"
            title="Closed 12 February, 17:00"
            message="You can still join the next event."
          />
          <RegistrationStatus
            state="over"
            title="This event was on 14 February"
            message="See the photos and what people made."
          />
        </div>
      </Part>

      <Part title="Empty sections">
        <div className="grid gap-6">
          {empty.map((kind) => (
            <EmptySection key={kind} kind={kind} href={kind === 'events' ? discord : '/parts'} />
          ))}
        </div>
      </Part>

      <Part title="Countdown">
        <div data-theme="dark" className="grid bg-canvas py-10 text-center text-default">
          <CountOrWords
            count={{ to: now + (33 * 24 + 8) * 3_600_000, words: 'Registration closes in' }}
            madeAt={now}
            isPrebuilt
          />
        </div>
      </Part>

      <Part title="Partners">
        <PartnerStrip partners={partners} />
      </Part>

      <DiscordBand href={discord} />

      <Part title="The yak">
        <ul className="grid grid-cols-2 gap-6 wrap-anywhere tablet:grid-cols-4 desktop:grid-cols-6">
          {yakPoses.map((pose) => (
            <li key={pose} className="grid content-end gap-2 border border-default bg-surface p-4">
              <Yak pose={pose} />
              <span className="type-label-md text-muted">{pose}</span>
            </li>
          ))}
        </ul>
        <ul className="grid grid-cols-3 gap-4 tablet:grid-cols-8">
          {yaks.map((yak, index) => (
            <li key={Object.values(yak).join()}>
              <YakPortrait yak={yak} tone={yakTones[(index + (index >> 3)) % yakTones.length]} />
            </li>
          ))}
        </ul>
      </Part>

      <Part title={`${Object.keys(coverTopics).length} covers in two looks`}>
        <ul className="grid grid-cols-2 gap-4 wrap-anywhere tablet:grid-cols-4 desktop:grid-cols-6">
          {coverKeys.map((key) => (
            <li key={key} className="grid gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...drawnCover(key)} alt="" loading="lazy" decoding="async" className="w-full" />
              <span className="type-body-sm text-muted">{key}</span>
            </li>
          ))}
        </ul>
      </Part>
    </>
  )
}
