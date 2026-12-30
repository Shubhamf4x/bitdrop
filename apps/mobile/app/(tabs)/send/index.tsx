import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { Button } from '@bitdrop/components'
import { PlusIcon, SendIcon } from '@bitdrop/components/icons'
import { useTranslation } from '@bitdrop/locales'
import { Layout, Planet, useTabBarHeight } from '@/src/components'
import { SelectFilesView, useFilePicker } from '@/src/transfer/send'
import { usePathname, useRouter } from 'expo-router'
import {
  formatSendButtonLabel,
  getSendPageCopy,
  getSendStep,
  isShareStep,
  useTransferStore,
  type SendComposeMode
} from '@bitdrop/domain'
import { continueShare, exceedsFileCountLimit } from '@bitdrop/domain'

const SEND_FLOW_PATHS = new Set(['/send', '/send/share'])

function NavigationController() {
  const router = useRouter()
  const pathname = usePathname()
  const connectionState = useTransferStore((s) => s.connectionState)
  const draftPhase = useTransferStore((s) => s.draftPhase)
  const step = getSendStep({ draftPhase, isPeerConnected: connectionState === 'peer-connected' })

  useEffect(() => {
    const target = step === 'preparing' || isShareStep(step) ? '/send/share' : '/send'

    if (!SEND_FLOW_PATHS.has(pathname)) return
    if (pathname === target) return

    if (target === '/send/share') {
      router.push('/send/share')
    } else if (router.canDismiss()) {
      router.dismissAll()
    }
  }, [step, pathname, router])

  return null
}

export default function SendSelectScreen() {
  const { t } = useTranslation(['send', 'common'])
  const selectedFiles = useTransferStore((s) => s.selectedFiles)
  const draftPhase = useTransferStore((s) => s.draftPhase)
  const connectionState = useTransferStore((s) => s.connectionState)
  const router = useRouter()

  const step = getSendStep({ draftPhase, isPeerConnected: connectionState === 'peer-connected' })
  const copy = getSendPageCopy(t, step)
  const hasSelectedFiles = selectedFiles.length > 0
  const fileCount = selectedFiles.filter((file) => file.kind !== 'text').length
  const textCount = selectedFiles.length - fileCount
  const tooManyFiles = exceedsFileCountLimit(fileCount)

  const openMenu = useCallback(() => router.push('/settings'), [router])

  const [mode, setMode] = useState<SendComposeMode>('files')
  const { browse, error } = useFilePicker()
  const tabBarHeight = useTabBarHeight()

  const planet = hasSelectedFiles ? (
    <Planet dome={112} inset={tabBarHeight}>
      <Button
        disabled={tooManyFiles}
        onClick={() => void continueShare(selectedFiles)}
        size='lg'
        variant='primary'
        icon={<SendIcon size={18} />}
      >
        {formatSendButtonLabel(fileCount, textCount, t)}
      </Button>
    </Planet>
  ) : (
    <Planet pose='wave' dome={166} inset={tabBarHeight}>
      {mode === 'files' ? (
        <Button onClick={browse} size='lg' variant='primary' icon={<PlusIcon size={18} />}>
          {t('send:actions.addFiles')}
        </Button>
      ) : null}
    </Planet>
  )

  return (
    <View style={{ flex: 1 }}>
      <NavigationController />
      <Layout
        title={copy.title}
        onMenuPress={openMenu}
        description={hasSelectedFiles ? undefined : t('common:app.loadingTagline')}
        planet={planet}
      >
        <SelectFilesView
          mode={mode}
          onModeChange={setMode}
          onBrowse={browse}
          error={tooManyFiles ? t('send:files.tooMany') : error}
        />
      </Layout>
    </View>
  )
}
