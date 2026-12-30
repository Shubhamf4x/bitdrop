import { Button } from '@bitdrop/components'
import {
  clearSession,
  opensRelaySettings,
  retryJoin,
  useTransferStore,
  type ConnectFailureCode
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { TransferActionGroup } from '../../components'
import { openSettingsPanel } from '../../components/Settings'

interface ConnectFailureActionsProps {
  code: ConnectFailureCode
}

export function ConnectFailureActions({ code }: ConnectFailureActionsProps) {
  const { t } = useTranslation(['receive', 'common'])
  const retryTopic = useTransferStore((s) => s.retryTopic)
  const showRelaySettings = opensRelaySettings(code)

  return (
    <TransferActionGroup>
      <Button onClick={clearSession} size='sm' variant={showRelaySettings ? 'ghost' : 'secondary'}>
        {t('receive:actions.useAnotherCode')}
      </Button>
      {showRelaySettings ? (
        <Button onClick={() => openSettingsPanel('connection')} size='sm' variant='secondary'>
          {t('receive:actions.openRelaySettings')}
        </Button>
      ) : null}
      {retryTopic ? (
        <Button onClick={retryJoin} size='sm' variant='primary'>
          {t('common:actions.tryAgain')}
        </Button>
      ) : null}
    </TransferActionGroup>
  )
}
