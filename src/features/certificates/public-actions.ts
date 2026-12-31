'use server'

import { publicAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { must } from '@/lib/db/must'
import { isLinkCode } from '@/lib/links'
import { type Checked, type CheckedPublic, checkSchema, linkSchema } from './schema-public'

/** One ID, four facts. Every other ID gets the same "not valid": cancelled, not made yet, or made up. */
export const checkCertificate = publicAction({
  name: 'certificates.check',
  input: checkSchema,
  // It only reads, and a guess has a billion IDs to choose from.
  askHuman: false,
  limits: (_, address) => [{ key: address, max: 30, seconds: 60 }],
  run: async ({ values: { number }, db }): Promise<{ found: CheckedPublic | null }> => {
    const [row] = must(await db.rpc('certificate_check', { p_public_id: number }))
    if (!row) return { found: null }
    return {
      found: {
        number: row.public_id,
        name: row.person_name,
        event: row.event_title,
        date: row.event_date,
        slug: row.event_slug as string | null,
      },
    }
  },
})

const badLink = 'This link does not work any more. Open it again from our newest email to you.'

/** What the private link in the email opens. The PDF itself comes from /api/certificates/file. */
export const certificateOfLink = publicAction({
  name: 'certificates.mine',
  input: linkSchema,
  askHuman: false,
  limits: () => [],
  run: async ({ values: { id, version, code }, db }): Promise<Checked> => {
    if (!isLinkCode('certificate', { id, version }, code)) {
      throw new ActionProblem('refused', badLink)
    }
    const [path, rows] = await Promise.all([
      db.rpc('certificate_file', { p_public_id: id, p_link_version: version }).then(must),
      db.rpc('certificate_check', { p_public_id: id }).then(must),
    ])
    const [row] = rows
    if (!path || !row) throw new ActionProblem('refused', badLink)
    return {
      number: row.public_id,
      name: row.person_name,
      event: row.event_title,
      date: row.event_date,
    }
  },
})
