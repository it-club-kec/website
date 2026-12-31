import { filesOf } from './media'
import { address, mine } from './registrations'
import { sql } from './sql'

/** Somebody who was at the door. */
export function checkIn(registration: number) {
  sql(`insert into public.check_ins (registration_id, scan_id, scanned_at)
    values (${registration}, gen_random_uuid(), now())`)
}

/** Groups that hold `mine` in their title, or belong to an event of these tests. */
export function removeGroups() {
  const events = `(select id from public.events where slug like '${mine}-%')`
  sql(`create temp table old on commit drop as select id from public.certificate_batches
      where event_title like '%${mine}%' or event_id in ${events};
    delete from private.jobs where kind = 'email.certificate' and payload ->> 'certificate' in
      (select id::text from public.certificates where batch_id in (select id from old));
    delete from private.jobs where kind = 'certificates.make' and payload ->> 'approval' in
      (select id::text from private.signature_approvals where batch_id in (select id from old));
    delete from private.approval_items where approval_id in
      (select id from private.signature_approvals where batch_id in (select id from old));
    delete from private.signature_approvals where batch_id in (select id from old);
    delete from public.certificates where batch_id in (select id from old);
    delete from public.certificate_batches where id in (select id from old);
    delete from public.certificate_test_addresses where email like '%@${mine}.example.test'`)
}

const pen = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#fff"/><path d="M60 200C140 20 240 40 260 180S420 240 540 80" stroke="${color}" stroke-width="9" fill="none"/><text x="380" y="280" font-size="40" fill="${color}">Sample</text></svg>`

/** A drawing that says "Sample". Nobody signs like this. */
export async function samplePicture(color = '#1a1a1a') {
  const { default: sharp } = await import('sharp')
  const picture = await sharp(Buffer.from(pen(color)))
    .png()
    .toBuffer()
  return new File([new Uint8Array(picture)], 'sample.png', { type: 'image/png' })
}

/** Signatures whose title holds `mine`. Gives the names of their files. */
export const removeSignatures = () =>
  sql(`delete from private.signatures where signer_title like '%${mine}%' returning file_path`)
    .split('\n')
    .filter(Boolean)

/** A row without a file, for a page that only shows the name. */
export const makeSigner = (name = 'Sample Signer') =>
  Number(
    sql(`insert into private.signatures (signer_name, signer_title, file_path, agreed_on)
      values ('${name}', 'Sample ${mine}', gen_random_uuid() || '.bin', current_date) returning id`),
  )

/** As if the workers finished: each person has a PDF, and the word that is given here. */
export async function makeFinished(
  admin: string,
  event: number | null,
  people: { name: string; news?: string }[],
  { send = false } = {},
) {
  const signer = makeSigner()
  const group = Number(
    sql(`insert into public.certificate_batches (kind, event_id, event_title, event_date, template, id_prefix, sentence, subject, message, signature_ids)
      values ('${event ? 'event' : 'other'}', ${event}, 'Python ${mine}', '2026-12-20', 'workshop', 'WS26', 'for finishing a workshop.',
        'Your certificate', 'Well done, {person_name}.', '{${signer}}') returning id`),
  )
  for (const { name } of people) {
    sql(`insert into public.certificates (batch_id, person_name, email)
      values (${group}, '${name}', '${address()}')`)
  }
  sql(
    `update public.certificate_batches set tested_version = version, accepted_version = version where id = ${group}`,
  )
  const approval = sql(
    `select public.certificate_approve('${admin}', ${group}, private.batch_hash(${group}), '{${signer}}', ${send})`,
  )
  sql(`delete from private.jobs where payload ->> 'approval' = '${approval}'`)
  const files = filesOf('certificates')
  const made: { id: number; number: string }[] = []
  for (const { news } of people) {
    const row = sql(
      `select certificate_id || ' ' || public_id || ' ' || file_path from public.certificate_next('${approval}')`,
    )
    const [id = '', number = '', path = ''] = row.split(' ')
    const { error } = await files.upload(path, Buffer.from('%PDF-1.7 made up'), {
      contentType: 'application/pdf',
    })
    if (error) throw error
    sql(`select public.certificate_made('${approval}', ${id}, '${path}')`)
    if (news) {
      sql(`update public.certificates set delivery = '${news}', delivery_at = now(), delivery_version = 1,
        state = '${news === 'delivered' ? 'sent' : 'failed'}' where id = ${id}`)
    }
    made.push({ id: Number(id), number })
  }
  return { group, made }
}
