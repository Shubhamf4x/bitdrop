import { useConnectingStatus } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { ReceiveStatusView } from './ReceiveStatusView'

export function ReceiveConnectingView() {
  const { t } = useTranslation(['receive'])
  return <ReceiveStatusView status={useConnectingStatus(t)} pose='seek' />
}
