import { ConnectStep } from '../components/wizard/ConnectStep'
import { DescribeStep } from '../components/wizard/DescribeStep'
import { KeyStep } from '../components/wizard/KeyStep'
import { ReviewStep } from '../components/wizard/ReviewStep'
import { Stepper } from '../components/wizard/Stepper'
import { useWizard, WizardProvider } from '../components/wizard/WizardContext'
import { useAuth } from '../lib/auth'

function Steps() {
  const { state, go } = useWizard()
  const { session } = useAuth()
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-strong">New eval run</h1>
        <p className="mt-1 text-text">Four steps. Nothing runs until you press Run.</p>
      </div>
      <Stepper current={state.step} onGo={go} />
      <div key={state.step} className="animate-enter">
        {state.step === 0 && <ConnectStep />}
        {state.step === 1 && <DescribeStep />}
        {state.step === 2 && <KeyStep />}
        {state.step === 3 && <ReviewStep token={session?.access_token} />}
      </div>
    </div>
  )
}

export function NewRun() {
  return (
    <WizardProvider>
      <Steps />
    </WizardProvider>
  )
}
