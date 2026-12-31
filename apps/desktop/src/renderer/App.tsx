import { useEffect, useState } from 'react'
import {
  acceptInvite,
  acceptJoinOffer,
  clearSession,
  dismissJoinOffer,
  getLeaveSessionMessage,
  useGroupStore,
  useJoinOffer,
  useTransferStore,
  useUpdateStore,
  useWhatsNew,
  type IncomingInvite
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { bridgeApi, hasBridge } from './api/bridgeApi'
import {
  ConfirmDialog,
  InviteBanner,
  OnboardingModal,
  PairRequestBanner,
  ToastProvider,
  UpdateBanner,
  type TransferTab,
  WhatsNewModal
} from './components'
import { isOnboardingCompleted, markOnboardingCompleted } from './lifecycle/onboardingStorage'
import { useExternalFiles } from './lifecycle/useExternalFiles'
import { whatsNewStorage } from './lifecycle/whatsNewStorage'
import { BridgeUnavailablePage, TransferPage } from './pages'

interface PendingTabSwitch {
  tab: TransferTab
  message: string
  onSwitched?: () => void
}

export default function App() {
  const { t } = useTranslation(['common', 'receive'])
  const [showOnboarding, setShowOnboarding] = useState(() => !isOnboardingCompleted())
  const [activeTab, setActiveTab] = useState<TransferTab>('send')
  const [pendingSwitch, setPendingSwitch] = useState<PendingTabSwitch | null>(null)
  const [version] = useState(() => (hasBridge() ? bridgeApi.pkg().version : ''))
  const role = useTransferStore((s) => s.role)
  const updatePromptOpen = useUpdateStore((s) => s.prompt !== 'closed')
  const whatsNew = useWhatsNew({
    version,
    storage: whatsNewStorage,
    isReturningUser: isOnboardingCompleted
  })
  const groupLinkOffered = useGroupStore((s) => s.pendingLink !== null)
  const joinOffered = useJoinOffer((s) => s.code !== null)
  const externalFiles = useExternalFiles(() => setActiveTab('send'))

  useEffect(() => {
    if (groupLinkOffered) setActiveTab('groups')
  }, [groupLinkOffered])

  const switchTab = (next: TransferTab, onSwitched?: () => void): void => {
    if (next === activeTab) {
      onSwitched?.()
      return
    }
    const sessionTab = role === 'sender' ? 'send' : 'receive'
    if (role !== null && next !== 'groups' && next !== sessionTab) {
      setPendingSwitch({ tab: next, message: getLeaveSessionMessage(t, role), onSwitched })
      return
    }
    setActiveTab(next)
    onSwitched?.()
  }

  const joinInvite = (invite: IncomingInvite): void => {
    acceptInvite(invite).catch((error) => console.error('App: acceptInvite failed', error))
  }

  const joinFromLink = () => {
    setActiveTab('receive')
    acceptJoinOffer().catch((error) => console.error('App: join from link failed', error))
  }

  const confirmSwitchTab = () => {
    if (!pendingSwitch) return
    const { tab, onSwitched } = pendingSwitch
    setPendingSwitch(null)
    setActiveTab(tab)
    clearSession()
      .catch((error) => console.error('App: clearSession failed', error))
      .then(() => onSwitched?.())
  }

  if (!hasBridge()) {
    return <BridgeUnavailablePage />
  }

  return (
    <ToastProvider>
      <TransferPage version={version} activeTab={activeTab} onTabChange={switchTab} />
      <PairRequestBanner />
      <InviteBanner
        onAccept={(invite) => switchTab('receive', () => joinInvite(invite))}
        onAutoAccept={(invite) => {
          setActiveTab('receive')
          joinInvite(invite)
        }}
      />
      {showOnboarding ? null : <UpdateBanner />}
      <OnboardingModal
        open={showOnboarding}
        onFinish={() => {
          markOnboardingCompleted()
          setShowOnboarding(false)
        }}
      />
      <WhatsNewModal
        open={whatsNew.release !== null && !updatePromptOpen && !showOnboarding}
        release={whatsNew.release}
        version={version}
        onClose={whatsNew.dismiss}
      />
      <ConfirmDialog
        open={pendingSwitch !== null}
        title={t('common:actions.endSession')}
        message={pendingSwitch?.message}
        confirmLabel={t('common:actions.continue')}
        cancelLabel={t('common:actions.cancel')}
        onConfirm={confirmSwitchTab}
        onCancel={() => setPendingSwitch(null)}
      />
      <ConfirmDialog
        open={joinOffered}
        title={t('receive:linkOffer.title')}
        message={t('receive:linkOffer.message')}
        confirmLabel={t('common:actions.connect')}
        cancelLabel={t('common:actions.cancel')}
        onConfirm={joinFromLink}
        onCancel={dismissJoinOffer}
      />
      <ConfirmDialog
        open={externalFiles.pending}
        title={t('common:actions.endSession')}
        message={getLeaveSessionMessage(t, role)}
        confirmLabel={t('common:actions.continue')}
        cancelLabel={t('common:actions.cancel')}
        onConfirm={externalFiles.confirm}
        onCancel={externalFiles.cancel}
      />
    </ToastProvider>
  )
}
