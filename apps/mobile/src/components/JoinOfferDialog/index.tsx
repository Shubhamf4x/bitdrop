import { useRouter } from 'expo-router'
import { acceptJoinOffer, dismissJoinOffer, useJoinOffer } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { ConfirmDialog } from '../ConfirmDialog'

export function JoinOfferDialog() {
  const { t } = useTranslation(['common', 'receive'])
  const router = useRouter()
  const isOffered = useJoinOffer((s) => s.code !== null)

  const join = () => {
    acceptJoinOffer().catch((err) => console.warn('JoinOfferDialog: join failed', err))
    router.navigate('/receive')
  }

  return (
    <ConfirmDialog
      open={isOffered}
      title={t('receive:linkOffer.title')}
      message={t('receive:linkOffer.message')}
      confirmLabel={t('common:actions.connect')}
      cancelLabel={t('common:actions.cancel')}
      onConfirm={join}
      onCancel={dismissJoinOffer}
    />
  )
}
