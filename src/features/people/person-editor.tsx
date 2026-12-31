'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Alert } from '@/components/alert'
import { plainYak, type YakStyle } from '@/components/art/yak-style'
import { Button } from '@/components/button'
import { TeamCard } from '@/components/cards/member-cards'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { HiddenValue } from '@/components/hidden-value'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { FormValues } from '@/lib/form-values'
import { useEditing } from '@/lib/use-editing'
import type { NewPhoto } from './new-photo'
import type { RealPhoto } from './person'
import { PhotoBox } from './photo-box'
import { PhotoDialog } from './photo-dialog'
import { PlacesBox, readPlaces } from './places-box'
import { RemovePerson } from './remove-person'
import { savePerson, savePhoto } from './staff-actions'
import type { PersonWords, StaffYear } from './team-words'
import { YakMaker } from './yak-maker'

/** For the sentence "You both changed: ...". */
const names: Record<keyof PersonWords, string> = {
  name: 'name',
  hair: 'hair of the mascot',
  hairColor: 'hair color of the mascot',
  clothes: 'clothes of the mascot',
  clothesColor: 'color of the clothes',
  face: 'face of the mascot',
  lashes: 'eyelashes of the mascot',
  glasses: 'glasses of the mascot',
  extra: 'what the mascot has on its head',
  photoId: 'photo',
  quote: 'quote',
  github: 'GitHub',
  linkedin: 'LinkedIn',
  email: 'email',
  places: 'years in the club',
}

const yakIn = (typed: Partial<Record<string, unknown>>) =>
  Object.fromEntries(
    Object.keys(plainYak).map((part) => [part, typed[part] ?? plainYak[part as keyof YakStyle]]),
  ) as YakStyle

const read = (typed: FormValues): PersonWords => {
  const text = (name: string) => String(typed[name] ?? '')
  return {
    name: text('name'),
    ...yakIn(typed),
    photoId: text('photoId'),
    quote: text('quote'),
    github: text('github'),
    linkedin: text('linkedin'),
    email: text('email'),
    places: readPlaces(typed),
  }
}

type Known = { titles: string[]; groups: string[] }
type EditorProps = {
  person: { id: number; version: number; words: PersonWords; photo: RealPhoto | null } | null
  /** Where a new person starts. */
  year?: StaffYear
  years: StaffYear[]
  known: Known
  /** What else on the site shows this photo. */
  photoAlsoIn?: string[]
}

/** Next keeps a page that somebody left, so a link to a new person starts an empty form. */
export function PersonEditor(props: EditorProps) {
  return <Editor key={useRouter().bfcacheId} {...props} />
}

function Editor({ person, year, years, known, photoAlsoIn = [] }: EditorProps) {
  const say = useToast()
  const { replace } = useRouter()
  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  const [waiting, setWaiting] = useState<NewPhoto | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [isMoving, setIsMoving] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID())
  const [removing, setRemoving] = useState(false)
  const { round, values, both, form, save } = useEditing<PersonWords>({
    loaded: person?.words ?? {
      name: '',
      ...plainYak,
      photoId: '',
      quote: '',
      github: '',
      linkedin: '',
      email: '',
      places: year ? [{ year: String(year.id), title: '', group: '' }] : [],
    },
    version: person?.version ?? 0,
    read,
  })

  async function send(typed: FormValues) {
    let leaves = false
    let savedId = 0
    setIsMoving(!person)
    try {
      const answer = await save(typed, async (mine, version) => {
        const sent = await savePerson({ ...mine, id: person?.id ?? null, version, requestId })
        if (sent.ok) savedId = sent.data.id
        return sent
      })
      if (!answer.ok || !answer.data.saved) return answer
      setLastSaved(typed)
      const { name } = answer.data.current
      if (waiting && savedId) {
        const sent = await savePhoto({ id: savedId, photo: waiting.photo }).catch(() => null)
        if (!sent?.ok) {
          // The person is there, so their own page is the place to try the photo again.
          say({ message: `${name} is on the team, but the photo did not arrive. Add it again.` })
          leaves = true
          replace(`/dashboard/team/${savedId}` as Route)
          return answer
        }
      }
      say({ message: person ? 'Saved' : `${name} is on the team` })
      if (!person) {
        const slug = years.find(
          ({ id }) => String(id) === answer.data.current.places[0]?.year,
        )?.slug
        leaves = true
        replace(`/dashboard/team${slug ? `?year=${slug}` : ''}` as Route)
      }
      return answer
    } finally {
      // Also when nothing came back, or the form stays locked with everything in it.
      if (!leaves) setIsMoving(false)
    }
  }

  return (
    <>
      <Form key={round} action={send}>
        <div
          ref={form}
          inert={isMoving}
          className="grid grid-cols-1 gap-5 tablet:gap-6 desktop:gap-8"
        >
          <PageHead
            title={person ? person.words.name : 'Add a person'}
            text="Shows on the team page of every year that is on the site."
          >
            {person && (
              <Button variant="secondary" size="md" onClick={() => setRemoving(true)}>
                Remove
              </Button>
            )}
            <SubmitButton size="md">{person ? 'Save' : 'Add to the team'}</SubmitButton>
          </PageHead>
          {both && person && (
            <EditedTogether
              parts={both.map((part) => names[part])}
              theirs={`/dashboard/team/${person.id}` as Route}
            />
          )}
          <Fields
            words={values}
            photo={waiting ? { src: waiting.preview } : (person?.photo ?? null)}
            isWaiting={waiting !== null}
            years={years}
            known={known}
            onPhoto={() => setChoosing(true)}
            onNoPhoto={() => (waiting ? setWaiting(null) : setRemoving(true))}
          />
        </div>
        <LeaveGuard
          saved={lastSaved}
          hasMore={both !== null || (waiting !== null && lastSaved === null)}
        />
      </Form>
      <PhotoDialog
        open={choosing}
        onClose={() => setChoosing(false)}
        onSave={async (next) => {
          if (!person) {
            setWaiting(next)
            return { ok: true, data: null }
          }
          const sent = await savePhoto({ id: person.id, photo: next.photo })
          if (sent.ok) say({ message: 'The photo is saved' })
          return sent
        }}
      />
      {person && (
        <RemovePerson
          key={person.photo?.src}
          id={person.id}
          name={person.words.name}
          hasPhoto={person.photo !== null}
          isOld={person.words.photoId !== ''}
          alsoIn={photoAlsoIn}
          open={removing}
          onClose={() => setRemoving(false)}
        />
      )}
    </>
  )
}

function Fields({
  words,
  photo,
  isWaiting,
  years,
  known,
  onPhoto,
  onNoPhoto,
}: {
  words: PersonWords
  photo: RealPhoto | null
  isWaiting: boolean
  years: StaffYear[]
  known: Known
  onPhoto: () => void
  onNoPhoto: () => void
}) {
  const [name, setName] = useState(words.name)
  const [yak, setYak] = useState<YakStyle>(() => yakIn({ ...words }))
  const [quote, setQuote] = useState(words.quote)
  const [links, setLinks] = useState({
    github: words.github,
    linkedin: words.linkedin,
    email: words.email,
  })
  const [first, setFirst] = useState(words.places[0])
  const link = (key: keyof typeof links) => ({
    name: key,
    placeholder: 'Leave empty to hide',
    value: links[key],
    onChange: (event: { target: { value: string } }) =>
      setLinks((now) => ({ ...now, [key]: event.target.value })),
  })
  const yearOf = years.find(({ id }) => String(id) === first?.year)

  return (
    <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_21.25rem]">
      <div className="grid grid-cols-1 gap-6">
        <Box title="Details">
          <Field
            label="Name"
            name="name"
            maxLength={80}
            autoComplete="off"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <PhotoBox
            name={name}
            src={photo?.src ?? null}
            isWaiting={isWaiting}
            onChange={onPhoto}
            onRemove={onNoPhoto}
          />
          <HiddenValue name="photoId" value={words.photoId} />
        </Box>
        <YakMaker yak={yak} onChange={setYak} />
        <PlacesBox places={words.places} years={years} known={known} onFirst={setFirst} />
        <Box title="Extra, only if they want">
          <TextArea
            label="Quote"
            name="quote"
            rows={2}
            maxLength={200}
            placeholder="Leave empty to hide"
            value={quote}
            onChange={(event) => setQuote(event.target.value)}
          />
          <Field label="GitHub" autoCapitalize="off" spellCheck={false} {...link('github')} />
          <Field label="LinkedIn" autoCapitalize="off" spellCheck={false} {...link('linkedin')} />
          <Field
            label="Email"
            type="email"
            hint="Everybody can see it on the page."
            autoComplete="off"
            {...link('email')}
          />
        </Box>
      </div>
      <div className="desktop:sticky desktop:top-6">
        <Box title="How it looks">
          <TeamCard
            member={{
              id: 0,
              name: name || 'Name',
              title: [first?.title || 'What they do', yearOf?.name].filter(Boolean).join(', '),
              group: '',
              quote: quote || null,
              yak,
              photo,
              links: { github: null, linkedin: null, email: null },
            }}
            tone="ink"
          />
          {!links.github && !links.linkedin && !links.email && (
            <Alert title="Links are hidden">They show once the person adds them.</Alert>
          )}
        </Box>
      </div>
    </div>
  )
}
