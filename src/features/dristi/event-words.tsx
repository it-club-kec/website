import { Accordion } from '@/components/accordion'
import { Blocks } from '@/components/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'

/** What staff wrote about an event: first the text, then the questions. Nothing when they wrote nothing. */
export function EventWords({ blocks, title }: { blocks: ShownBlock[]; title: string }) {
  const questions = blocks.filter((block) => block.type === 'question')
  const about = blocks.filter(({ type }) => type !== 'question')
  return (
    <>
      {about.length > 0 && (
        <section aria-label={title} className="page-width section-space">
          <div className="max-w-190">
            <Blocks blocks={about} />
          </div>
        </section>
      )}
      {questions.length > 0 && (
        <section className="page-width flex flex-col gap-8 section-space desktop:flex-row desktop:justify-between desktop:gap-10">
          <h2 className="type-heading-xl">Before you ask</h2>
          <div className="min-w-0 desktop:w-155 desktop:shrink-0">
            {questions.map(({ question, answer }, index) => (
              <Accordion key={question} question={question} open={index === 0}>
                {answer}
              </Accordion>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
