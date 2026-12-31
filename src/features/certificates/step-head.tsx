import { PageHead } from '@/components/dashboard/page-head'
import { Stepper } from '@/components/stepper'
import { certificateSteps } from '@/features/tour/steps/certificates'

const steps = ['Template', 'Details', 'People', 'Check and send']
const { design, details, people, check } = certificateSteps
const tours = { 1: design, 2: details, 3: people, 4: check }

export function StepHead({ step, text }: { step: 1 | 2 | 3 | 4; text: string }) {
  return (
    <>
      <PageHead title="New certificates" text={text} tour={tours[step]} />
      <div data-tour="certificate-steps">
        <Stepper steps={steps} current={step} />
      </div>
    </>
  )
}
