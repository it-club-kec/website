'use client'

import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import type { Questions } from './feedback'
import { saveQuestions } from './staff-actions'

export function QuestionsForm({ event, questions }: { event: number; questions: Questions }) {
  const say = useToast()
  return (
    <Form
      action={(values: Questions) => saveQuestions({ event, ...values })}
      onDone={() => say({ message: 'Questions saved' })}
      actions={
        <SubmitButton variant="secondary" size="md" className="justify-self-start">
          Save
        </SubmitButton>
      }
    >
      <Field
        label="Question 1"
        name="liked"
        defaultValue={questions.liked}
        maxLength={120}
        required
      />
      <Field
        label="Question 2"
        name="better"
        defaultValue={questions.better}
        maxLength={120}
        required
      />
    </Form>
  )
}
