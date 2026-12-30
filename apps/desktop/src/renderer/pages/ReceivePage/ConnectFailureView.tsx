import { StatusState } from '@bitdrop/components'
import { getConnectFailureStatus, type ConnectFailureCode } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { PlanetScene } from '../../components/PlanetScene'

interface ConnectFailureViewProps {
  code: ConnectFailureCode
}

export function ConnectFailureView({ code }: ConnectFailureViewProps) {
  const { t } = useTranslation(['receive'])
  const status = getConnectFailureStatus(t, code)

  return (
    <div className='flex h-full items-start justify-center pt-[4vh]'>
      <PlanetScene pose='lost' />
      <StatusState {...status} />
    </div>
  )
}
