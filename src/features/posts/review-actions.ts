'use server'

import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { readBlocks } from '@/lib/blocks'
import { refresh } from '@/lib/cache'
import { must } from '@/lib/db/must'
import {
  addNoteSchema,
  answerNoteSchema,
  askForChangesSchema,
  changeNoteSchema,
  noteSchema,
} from './schema'

export const addNote = staffAction({
  name: 'posts.note.add',
  right: 'publish',
  input: addNoteSchema,
  run: async ({ values: { id, version, block, ...note }, db }) => {
    const post = must(
      await db.from('posts').select('version, state, blocks').eq('id', id).maybeSingle(),
    )
    if (!post) throw new ActionProblem('not_allowed')
    if (post.state !== 'in_review') {
      throw new ActionProblem('refused', 'It is not waiting for a review any more.')
    }
    if (post.version !== version) throw new ActionProblem('changed')
    // A block that is gone since the note was started is kept as the reviewer read it.
    const stored = block && readBlocks(post.blocks).find((one) => one.id === block.id)
    must(await db.from('post_notes').insert({ post_id: id, block: stored ?? block, ...note }))
    refresh()
  },
})

/** The database changes nothing once a note was sent, and says so only by its silence. */
function changed(rows: unknown[]) {
  if (rows.length === 0) {
    throw new ActionProblem('refused', 'This note was sent already, so it stays as it is.')
  }
  refresh()
}

export const changeNote = staffAction({
  name: 'posts.note.change',
  right: 'publish',
  input: changeNoteSchema,
  run: async ({ values: { id, ...note }, db }) =>
    changed(must(await db.from('post_notes').update(note).eq('id', id).select('id'))),
})

export const removeNote = staffAction({
  name: 'posts.note.remove',
  right: 'publish',
  input: noteSchema,
  run: async ({ values: { id }, db }) =>
    changed(must(await db.from('post_notes').delete().eq('id', id).select('id'))),
})

/** For the writer. "Use it" is not here: it is saved together with the text that it changes. */
export const answerNote = staffAction({
  name: 'posts.note.answer',
  right: 'write',
  input: answerNoteSchema,
  run: async ({ values: { id, answer }, db }) => {
    must(await db.rpc('post_note_done', { p_note: id, p_how: answer }))
    refresh()
  },
})

const reasons: Record<string, string> = {
  not_waiting: 'It is not waiting for a review any more.',
  needs_words: 'Leave a note or write a few words first, so the writer knows what to do.',
}

export const askForChanges = staffAction({
  name: 'posts.ask',
  right: 'publish',
  input: askForChangesSchema,
  run: async ({ values: { id, version, words }, db }) => {
    const answer = await db.rpc('post_ask_for_changes', {
      p_id: id,
      p_version: version,
      p_words: words,
    })
    const reason = reasons[answer.error?.message ?? '']
    if (reason) throw new ActionProblem('refused', reason)
    must(answer)
    refresh()
  },
})
