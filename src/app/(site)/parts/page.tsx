import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Accordion } from '@/components/accordion'
import { Alert, type AlertTone } from '@/components/alert'
import { Avatar, type AvatarSize } from '@/components/avatar'
import { Badge, type BadgeTone } from '@/components/badge'
import { Breadcrumb } from '@/components/breadcrumb'
import { Button, IconButton, type ButtonSize, type ButtonVariant } from '@/components/button'
import { Checkbox, RadioGroup, Switch } from '@/components/choice'
import { CodeBlock } from '@/components/code-block'
import { DateTile, type DateTileTone } from '@/components/date-tile'
import { Field, Select, TextArea } from '@/components/field'
import { FileUpload } from '@/components/file-upload'
import { FilterChipLink } from '@/components/filter-chip'
import { ExternalLink, TextLink } from '@/components/link'
import { LoadingCard } from '@/components/loading-card'
import { Pagination } from '@/components/pagination'
import { ProgressBar } from '@/components/progress-bar'
import { Quote } from '@/components/quote'
import { ScheduleRow } from '@/components/schedule-row'
import { SearchField } from '@/components/search-field'
import { SegmentedControl } from '@/components/segmented-control'
import { Spinner } from '@/components/spinner'
import { Stepper } from '@/components/stepper'
import { TabPanels } from '@/components/tab-panels'
import { Table } from '@/components/table'
import { Tabs } from '@/components/tabs'
import { ToastProvider } from '@/components/toast'
import { Tooltip } from '@/components/tooltip'
import {
  ClosingAlert,
  Filters,
  FloatingParts,
  FormWithTabs,
  JoinForm,
  SharedDialog,
} from './try-outs'

export const metadata: Metadata = { title: 'Parts', robots: { index: false } }

const variants: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'danger']
const sizes: ButtonSize[] = ['lg', 'md', 'sm']
const badges: BadgeTone[] = ['neutral', 'brand', 'accent', 'success', 'warning', 'danger', 'info']
const alerts: AlertTone[] = ['info', 'success', 'warning', 'danger']
const dateTones: DateTileTone[] = ['volt', 'accent', 'inverse']
const avatarSizes: AvatarSize[] = ['sm', 'md', 'lg']

const semesters = [
  { value: 'first', label: 'First semester' },
  { value: 'second', label: 'Second semester' },
]
const roles = [
  { value: 'admin', label: 'Admin', description: 'Everything, and adds people' },
  { value: 'maintainer', label: 'Maintainer', description: 'Events, scores, registrations' },
  { value: 'writer', label: 'Writer', description: 'Guides and articles' },
]
const teams = [
  { rank: 1, name: 'Null Pointers', members: 4, solved: 7, last: '14:20', score: 1500 },
  { rank: 2, name: 'Root Access', members: 3, solved: 7, last: '14:02', score: 1400 },
  { rank: 3, name: 'Byte Me', members: 4, solved: 6, last: '13:45', score: 1100 },
]
const example = {
  width: 96,
  height: 96,
  alt: '',
  src: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2'><path fill='teal' d='M0 0h2v2z'/><path fill='navy' d='M0 0v2h2z'/></svg>",
}

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-6 border-t border-default pt-8">
      <h2 className="type-heading-lg">{name}</h2>
      {children}
    </section>
  )
}

const threeColumns = 'grid gap-6 tablet:grid-cols-2 desktop:grid-cols-3'

export default function PartsPage() {
  return (
    <ToastProvider>
      <div className="page-width section-space grid grid-cols-[minmax(0,1fr)] gap-16">
        <h1 className="type-heading-xl">Parts</h1>

        <Part name="Button">
          {variants.map((variant) => (
            <div key={variant} className="flex flex-wrap items-center gap-4">
              {sizes.map((size) => (
                <div key={size} className="flex flex-wrap items-center gap-2">
                  <Button variant={variant} size={size} iconAfter="arrow-forward">
                    {`Save ${variant}`}
                  </Button>
                  <Button variant={variant} size={size} loading>
                    Saving
                  </Button>
                  <Button variant={variant} size={size} disabled>
                    Off
                  </Button>
                  <Tooltip label={`Add ${variant}`}>
                    <IconButton
                      variant={variant}
                      size={size}
                      icon="add"
                      label={`Add ${variant} ${size}`}
                    />
                  </Tooltip>
                </div>
              ))}
            </div>
          ))}
        </Part>

        <Part name="Link">
          <div className="flex flex-wrap gap-8">
            <TextLink href="/parts">See all events</TextLink>
            <TextLink href="/parts" arrow={false}>
              Forgot password
            </TextLink>
            <ExternalLink href="https://github.com">Open GitHub</ExternalLink>
          </div>
          <p className="max-w-160">
            In a sentence, a link is{' '}
            <TextLink href="/parts" look="inline">
              underlined
            </TextLink>
            . It can go to{' '}
            <ExternalLink href="https://github.com" look="inline">
              another website
            </ExternalLink>{' '}
            or to{' '}
            <ExternalLink href="mailto:club@example.test" look="inline">
              an email address
            </ExternalLink>
            .
          </p>
        </Part>

        <Part name="Field">
          <div className={threeColumns}>
            <Field label="Full name" name="a" placeholder="As on your college ID" />
            <Field label="Filled" name="b" defaultValue="Asha Example" hint="Your real name" />
            <Field
              label="With an error"
              name="c"
              defaultValue="name@college"
              error="Add the part after the dot, like name@college.edu."
            />
            <Field label="Off" name="d" defaultValue="You cannot change this" disabled />
            <Field label="Date" name="e" type="date" defaultValue="2027-02-14" />
            <Field label="Starts" name="f" type="time" defaultValue="10:00" />
            <Field label="Empty date" name="g" type="date" />
            <Field label="Date and time" name="h" type="datetime-local" />
            <Field label="Seats" name="i" type="number" min={1} defaultValue={40} />
          </div>
        </Part>

        <Part name="Select">
          <div className={threeColumns}>
            <Select label="Semester" name="j" options={semesters} hint="The one you are in now" />
            <Select label="Filled" name="k" options={semesters} defaultValue="second" required />
            <Select label="With an error" name="l" options={semesters} error="Choose one." />
            <Select label="Off" name="m" options={semesters} disabled />
          </div>
        </Part>

        <Part name="Text area">
          <div className={threeColumns}>
            <TextArea
              label="What people will do"
              name="n"
              placeholder="A sentence is enough"
              hint="Visitors see this"
            />
            <TextArea label="With an error" name="o" error="Fill this in." />
            <TextArea label="Off" name="p" defaultValue="You cannot change this" disabled />
          </div>
        </Part>

        <Part name="Checkbox, switch and radio">
          <div className={threeColumns}>
            <div>
              <Checkbox label="Off" name="q1" />
              <Checkbox label="On" name="q2" defaultChecked />
              <Checkbox label="Some of them" name="q3" mixed />
              <Checkbox label="Cannot be used" name="q4" disabled />
              <Checkbox label="On and cannot be used" name="q5" defaultChecked disabled />
              <Checkbox
                label="We have read the rules, which are long enough to need a second line here"
                name="q6"
                error="Tick this box to go on."
              />
            </div>
            <div>
              <Switch label="Take registrations" name="r1" defaultChecked />
              <Switch label="Has a leaderboard" name="r2" hint="Changes at once" />
              <Switch label="Cannot be used" name="r3" disabled />
              <Switch label="On and cannot be used" name="r4" defaultChecked disabled />
            </div>
            <RadioGroup
              label="What it shows"
              name="s"
              defaultValue="own"
              options={[
                { value: 'next', label: 'The next event, by itself' },
                { value: 'own', label: 'My own message', description: 'One short sentence' },
                { value: 'none', label: 'Nothing, hide the strip' },
              ]}
            />
            <RadioGroup
              label="Role"
              name="t"
              look="cards"
              defaultValue="writer"
              options={roles}
              className="max-w-100"
            />
            <RadioGroup
              label="With an error"
              name="u"
              options={roles.slice(0, 2)}
              error="Choose one."
            />
          </div>
        </Part>

        <Part name="Search field and file upload">
          <div className={threeColumns}>
            <SearchField label="Search events" name="v" />
            <SearchField label="Search guides" name="w" defaultValue="Git" />
          </div>
          <div className={threeColumns}>
            <FileUpload
              label="Drop a file or choose one"
              name="x"
              accept="application/pdf,image/png"
              hint="PDF or PNG, up to 10 MB"
            />
            <FileUpload
              label="This file is too large"
              name="y"
              error="Choose a file under 10 MB"
              hint="PDF or PNG, up to 10 MB"
            />
            <FileUpload label="Cannot be used" name="z" hint="Save the event first" disabled />
          </div>
        </Part>

        <Part name="Form">
          <p className="max-w-160 text-muted">
            Try it. An email with the word taken is refused on the field, and one with the word down
            is refused for the whole form.
          </p>
          <JoinForm />
          <p className="max-w-160 text-muted">
            A wrong field in a closed tab opens its tab. The other ones are named in the message.
          </p>
          <FormWithTabs />
          <p className="max-w-160 text-muted">
            In a dialog, the form goes inside and takes the buttons. A reason with the word closed
            is refused.
          </p>
          <SharedDialog />
        </Part>

        <Part name="Filter chip and segmented control">
          <Filters />
          <nav aria-label="Event" className="flex flex-wrap gap-2">
            <FilterChipLink href="/parts" selected>
              Details
            </FilterChipLink>
            <FilterChipLink href="/parts" selected={false}>
              People
            </FilterChipLink>
          </nav>
          <div>
            <SegmentedControl
              label="Which events"
              name="when"
              options={[
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'past', label: 'Past' },
                { value: 'mine', label: 'Mine' },
              ]}
            />
          </div>
        </Part>

        <Part name="Tabs">
          <Tabs
            label="Dristi pages"
            current="Overview"
            items={['Overview', 'Hackathon', 'CTF', 'Games'].map((label) => ({
              label,
              href: '/parts',
            }))}
          />
          <TabPanels
            label="Rules"
            tabs={[
              { label: 'Before', panel: <p>Make a team of two to four.</p> },
              { label: 'During', panel: <p>Ask a mentor when you are stuck.</p> },
              { label: 'After', panel: <p>Show what you built in three minutes.</p> },
            ]}
          />
        </Part>

        <Part name="Breadcrumb, pagination and stepper">
          <Breadcrumb
            trail={[
              { label: 'Home', href: '/' },
              { label: 'Events', href: '/parts' },
            ]}
            current="Git and GitHub from zero"
          />
          <Pagination
            label="First example"
            page={2}
            pages={9}
            href={(page) => ({ pathname: '/parts', query: { page } })}
          />
          <Pagination
            label="Second example"
            page={5}
            pages={9}
            href={(page) => ({ pathname: '/parts', query: { page } })}
          />
          <Pagination
            label="Third example"
            page={1}
            pages={3}
            href={(page) => ({ pathname: '/parts', query: { page } })}
          />
          <Stepper steps={['You', 'Your team', 'Your idea', 'Confirm']} current={2} />
        </Part>

        <Part name="Badge">
          <div className="flex flex-wrap gap-3">
            {badges.map((tone) => (
              <Badge key={tone} tone={tone}>
                {tone}
              </Badge>
            ))}
          </div>
        </Part>

        <Part name="Avatar and date tile">
          {avatarSizes.map((size) => (
            <div key={size} className="flex flex-wrap gap-4">
              <Avatar name="Asha Example" size={size} />
              <Avatar size={size} />
              <Avatar picture={example} size={size} />
              <Avatar art={<span className="bg-accent" />} size={size} />
            </div>
          ))}
          <div className="flex flex-wrap gap-4">
            {dateTones.map((tone) => (
              <DateTile key={tone} at="2027-01-24T04:15:00Z" tone={tone} />
            ))}
            {dateTones.map((tone) => (
              <DateTile key={tone} at="2027-01-24T04:15:00Z" tone={tone} size="lg" />
            ))}
          </div>
        </Part>

        <Part name="Accordion">
          <div className="max-w-160">
            <Accordion question="Do I need to know how to code?" open>
              No. Workshops start from zero and mentors help you through each step.
            </Accordion>
            <Accordion question="Is it free?">Yes, always.</Accordion>
          </div>
        </Part>

        <Part name="Code block and quote">
          <div className="grid gap-6 desktop:grid-cols-2">
            <CodeBlock
              title="Terminal"
              code={
                'git clone <repo>\ncd project\nnpm install && npm run build && npm run start -- --port 3000 --hostname 0.0.0.0'
              }
            />
            <Quote
              text="Say what changed for this person in one or two sentences."
              name="Asha Example"
              about="Fourth semester"
            />
          </div>
        </Part>

        <Part name="Schedule row">
          <ol>
            <ScheduleRow
              startsAt="2027-02-14T04:15:00Z"
              title="Set up your laptop"
              details="Computer lab"
            />
            <ScheduleRow
              startsAt="2027-02-14T04:45:00Z"
              title="HTML and CSS"
              details="Computer lab"
              isNow
            />
            <ScheduleRow
              startsAt="2027-02-14T06:15:00Z"
              title="Short break"
              details="Canteen"
              isBreak
            />
          </ol>
        </Part>

        <Part name="Table">
          <Table
            caption="CTF scores"
            columns={[
              { label: 'Rank', cell: (team) => team.rank, nowrap: true },
              { label: 'Team', cell: (team) => team.name, strong: true },
              { label: 'Members', cell: (team) => team.members },
              { label: 'Solved', cell: (team) => team.solved },
              { label: 'Last flag', cell: (team) => team.last, nowrap: true },
              { label: 'Score', cell: (team) => team.score, align: 'end', nowrap: true },
            ]}
            rows={teams}
            rowKey={(team) => team.rank}
            highlight={(team) => team.rank === 1}
          />
        </Part>

        <Part name="Alert">
          <div className="grid gap-6 desktop:grid-cols-2">
            {alerts.map((tone) => (
              <Alert key={tone} tone={tone} title="Alert title">
                Say what is happening in one sentence.
              </Alert>
            ))}
            <ClosingAlert />
          </div>
        </Part>

        <Part name="Dialog, bottom sheet, message and menu">
          <FloatingParts />
        </Part>

        <Part name="Progress and loading">
          <Spinner />
          <div className={threeColumns}>
            <ProgressBar label="12 seats left" value={28} max={40} text="28 of 40" />
            <ProgressBar label="Uploading" value={100} tone="done" text="Done" />
            <ProgressBar label="Uploading" value={35} tone="error" text="Stopped" />
          </div>
          <div className="max-w-96">
            <LoadingCard label="Loading events" />
          </div>
        </Part>
      </div>
    </ToastProvider>
  )
}
