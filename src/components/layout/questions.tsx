import type { ReactNode } from 'react'
import { JsonLd, questionsData } from '@/app/json-ld'
import { Accordion } from '../accordion'
import { Reveal } from '../motion/reveal'

/** `[question, answer]`. Programs get only the answers that are plain words. */
export function Questions({
  id,
  questions,
  band = false,
}: {
  id?: string
  questions: [string, ReactNode][]
  /** On a color of its own, when the part above has the color of the page. */
  band?: boolean
}) {
  const inWords = questions.filter((pair): pair is [string, string] => typeof pair[1] === 'string')
  return (
    <Reveal className={band ? 'bg-subtle' : undefined}>
      <JsonLd data={[questionsData(inWords)]} />
      <section
        id={id}
        className="page-width flex scroll-mt-20 flex-col gap-8 section-space outline-none desktop:flex-row desktop:justify-between desktop:gap-10"
      >
        <h2 className="type-heading-xl">Questions people ask</h2>
        <div className="min-w-0 desktop:w-155 desktop:shrink-0">
          {questions.map(([question, answer], n) => (
            <Accordion key={question} question={question} open={n === 0}>
              {answer}
            </Accordion>
          ))}
        </div>
      </section>
    </Reveal>
  )
}
