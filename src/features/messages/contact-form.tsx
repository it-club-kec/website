'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { Field, Select, TextArea, type Option } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { Sent, takeFocus } from '@/features/site/sent'
import { sendMessage } from './actions'

export function ContactForm({ topics }: { topics: Option[] }) {
  const [step, setStep] = useState<'first' | 'sent' | 'another'>('first')
  if (step === 'sent') {
    return (
      <Sent title="Message sent" text="We will answer by email.">
        <Button variant="secondary" onClick={() => setStep('another')}>
          Write another one
        </Button>
      </Sent>
    )
  }
  return (
    <Form
      action={sendMessage}
      onDone={() => setStep('sent')}
      requestId
      submit="Send message"
      submitIcon="arrow-forward"
    >
      <Field
        ref={step === 'another' ? takeFocus : undefined}
        label="Your name"
        name="name"
        placeholder="Full name"
        autoComplete="name"
        required
      />
      <Field
        label="Email"
        name="email"
        type="email"
        placeholder="name@college.edu"
        autoComplete="email"
        required
      />
      <Select label="What is it about?" name="about" options={topics} required />
      <TextArea label="Message" name="message" placeholder="What do you need?" required />
      <HumanCheck />
    </Form>
  )
}
