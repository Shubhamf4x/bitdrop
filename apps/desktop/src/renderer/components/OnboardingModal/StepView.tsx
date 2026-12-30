import { OnboardingArt } from '@bitdrop/components'
import type { OnboardingStepKind } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Planet } from '../PlanetScene'
import { PageHeading } from './PageHeading'
import { VisualCard } from './VisualCard'

interface StepViewProps {
  kind: OnboardingStepKind
}

export function StepView({ kind }: StepViewProps) {
  const { t } = useTranslation(['onboarding'])

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <VisualCard>
        {kind === 'welcome' ? <Planet pose='wave' dome={84} /> : null}
        <div
          className={`absolute inset-0 flex justify-center ${kind === 'welcome' ? 'items-start pt-8' : 'items-center'}`}
        >
          <OnboardingArt kind={kind} />
        </div>
      </VisualCard>

      <div className='pt-6'>
        <PageHeading
          title={t(`onboarding:steps.${kind}.title`)}
          description={t(`onboarding:steps.${kind}.description`)}
        />
      </div>
    </div>
  )
}
