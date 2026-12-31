import { Blocks } from '@/components/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import type { EventDetails } from './event'
import { Schedule } from './schedule'

/** The text of an event, its schedule, and then the questions people ask about it. */
export function EventBody({
  blocks,
  schedule,
  endsAt,
  madeAt,
}: Pick<EventDetails, 'schedule' | 'endsAt'> & { blocks: ShownBlock[]; madeAt: number }) {
  const questions = blocks.filter(({ type }) => type === 'question')
  const about = blocks.filter(({ type }) => type !== 'question')
  return (
    <div className="grid w-full max-w-190 min-w-0 grid-cols-1 gap-12">
      {about.length > 0 && <Blocks blocks={about} />}
      {schedule.length > 0 && <Schedule steps={schedule} endsAt={endsAt} madeAt={madeAt} />}
      {questions.length > 0 && (
        <section>
          <h2 className="type-heading-lg">Questions</h2>
          <Blocks blocks={questions} />
        </section>
      )}
    </div>
  )
}
