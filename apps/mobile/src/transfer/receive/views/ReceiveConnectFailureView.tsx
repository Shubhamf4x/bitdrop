import { useEffect } from 'react'
import { useRouter } from 'expo-router'
import { Button } from '@bitdrop/components'
import {
  clearSession,
  getConnectFailureStatus,
  opensRelaySettings,
  retryJoin,
  useTransferStore,
  type ConnectFailureCode
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { errorTap } from '@/src/haptics'
import { ReceiveStatusView } from './ReceiveStatusView'

interface ReceiveConnectFailureViewProps {
  code: ConnectFailureCode
}

export function ReceiveConnectFailureView({ code }: ReceiveConnectFailureViewProps) {
  const { t } = useTranslation(['receive', 'common'])
  const router = useRouter()
  const retryTopic = useTransferStore((s) => s.retryTopic)
  const status = getConnectFailureStatus(t, code)

  useEffect(() => {
    errorTap()
  }, [])

  const footer = (
    <>
      {retryTopic ? (
        <Button onClick={retryJoin} size='lg' variant='primary' width='full'>
          {t('common:actions.tryAgain')}
        </Button>
      ) : null}
      {opensRelaySettings(code) ? (
        <Button
          onClick={() => router.push('/connection')}
          size='lg'
          variant='secondary'
          width='full'
        >
          {t('receive:actions.openRelaySettings')}
        </Button>
      ) : null}
      <Button onClick={clearSession} size='lg' variant='ghost' width='full'>
        {t('receive:actions.useAnotherCode')}
      </Button>
    </>
  )

  return <ReceiveStatusView status={status} pose='lost' footer={footer} />
}
