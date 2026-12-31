'use client'

import { useState } from 'react'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { FormValues } from '@/lib/form-values'
import { useEditing } from '@/lib/use-editing'
import { saveSettings } from './setting-actions'
import { socialSites, type SettingWords } from './setting-words'

/** For the sentence "You both changed: ...". */
const names: Record<keyof SettingWords, string> = {
  discord: 'Discord',
  instagram: 'Instagram',
  facebook: 'Facebook',
  github: 'GitHub',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  place: 'place',
  socialName: 'name on social media',
  answerTime: 'answer time',
}

export function SettingsEditor({ words, version }: { words: SettingWords; version: number }) {
  const say = useToast()
  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  const { round, values, both, form, save } = useEditing<SettingWords>({
    loaded: words,
    version,
    read: (typed) => typed as unknown as SettingWords,
  })

  async function send(typed: FormValues) {
    const answer = await save(typed, (mine, version) => saveSettings({ ...mine, version }))
    if (!answer.ok || !answer.data.saved) return answer
    setLastSaved(typed)
    say({ message: 'Saved. It is on the site now.' })
    return answer
  }

  return (
    <Form key={round} action={send}>
      <div ref={form} className="grid grid-cols-1 gap-5 tablet:gap-6 desktop:gap-8">
        <PageHead
          title="Links and switches"
          text="Where the club is found, and what visitors can do on the site."
        >
          <SubmitButton size="md">Save links</SubmitButton>
        </PageHead>
        {both && (
          <EditedTogether parts={both.map((part) => names[part])} theirs="/dashboard/pages/links" />
        )}
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-2">
          <Box title="Links of the club">
            <p className="text-muted">They stand in the footer. An empty one is not shown.</p>
            {Object.entries(socialSites).map(([name, { label }]) => (
              <Field
                key={name}
                label={label}
                name={name}
                defaultValue={values[name as keyof typeof socialSites]}
                hint={
                  name === 'discord'
                    ? 'The invite link. Buttons all over the site lead there.'
                    : undefined
                }
                required={name === 'discord'}
                maxLength={300}
                autoCapitalize="off"
                spellCheck={false}
              />
            ))}
          </Box>
          <Box title="On the Contact page">
            <p className="text-muted">An empty line is not shown.</p>
            <Field label="Place" name="place" defaultValue={values.place} maxLength={80} />
            <Field
              label="Name on social media"
              name="socialName"
              defaultValue={values.socialName}
              maxLength={80}
            />
            <Field
              label="Answer time"
              name="answerTime"
              defaultValue={values.answerTime}
              maxLength={80}
            />
          </Box>
        </div>
      </div>
      <LeaveGuard saved={lastSaved} hasMore={both !== null} />
    </Form>
  )
}
