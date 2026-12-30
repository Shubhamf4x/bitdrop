import { StatusState } from '@bitdrop/components'
import { useConnectingStatus } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { PlanetScene } from '../../components/PlanetScene'

export function ReceiveConnectingView() {
  const { t } = useTranslation(['receive'])
  const status = useConnectingStatus(t)

  return (
    <div className='flex h-full items-start justify-center pt-[4vh]'>
      <PlanetScene pose='seek' />
      <StatusState {...status} />
    </div>
  )
}
