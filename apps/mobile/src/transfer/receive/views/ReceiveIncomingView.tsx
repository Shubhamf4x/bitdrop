import { useCallback, type ReactNode } from 'react'
import { Linking, View, StyleSheet } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import {
  DownloadRow,
  ReceivedTextGroup,
  RowGroup,
  TransferDashboard,
  rowKey,
  useTheme
} from '@bitdrop/components'
import {
  formatTransferRate,
  getDownloadRowLabels,
  getOfferKey,
  getTransferStats,
  isReceiveRowLocked,
  summarizeReceive,
  useReceiveActions,
  useReceiveDownloads,
  useStableCallback,
  type DownloadRowDisplay,
  type ReceiveFileOffer,
  type ReceiveRow,
  type TransferRate
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { lightTap } from '@/src/haptics'
import { GlassCard } from '@/src/components/GlassCard'
import { openCompletedFile } from '../utils/openCompletedFile'
import { Text } from '@/src/components/ThemedText'

function withTap<Args extends unknown[]>(action: (...args: Args) => void) {
  return (...args: Args) => {
    lightTap()
    action(...args)
  }
}

function openOffer(offer: ReceiveFileOffer): void {
  openCompletedFile(getOfferKey(offer))
}

interface ReceiveIncomingViewProps {
  pendingLabel?: string
  hideFilesTitle?: boolean
  rows?: ReceiveRow[]
  lockedKeys?: ReadonlySet<string>
  rowsFooter?: ReactNode
}

export function ReceiveIncomingView({
  pendingLabel,
  hideFilesTitle,
  rows,
  lockedKeys,
  rowsFooter
}: ReceiveIncomingViewProps) {
  const { t } = useTranslation(['receive', 'common', 'errors', 'send'])
  const { theme } = useTheme()
  const c = theme.colors
  const downloads = useReceiveDownloads()
  const actions = useReceiveActions(downloads)
  const summary = summarizeReceive(downloads)
  const visibleRows = rows ?? downloads.rows
  const lockedLabel = t('receive:relayLimit.locked')
  const rateLabelFor = useCallback(
    (rate: TransferRate | undefined) => formatTransferRate(rate, t),
    [t]
  )
  const labelsFor = useCallback(
    (display: DownloadRowDisplay) => getDownloadRowLabels(t, display, pendingLabel),
    [t, pendingLabel]
  )
  const resumeFile = useStableCallback(withTap(actions.resumeFile))
  const pauseFile = useStableCallback(withTap(actions.pauseFile))
  const pauseFolder = useStableCallback(withTap(actions.pauseFolder))
  const resumeFolder = useStableCallback(withTap(actions.resumeFolder))

  if (!downloads.hasFiles && downloads.textOffers.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={[styles.waitingText, { color: c.colorTextMuted }]}>
          {t('receive:status.waitingForFiles')}
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {summary ? (
        <GlassCard>
          <TransferDashboard
            size={88}
            percent={summary.percent}
            active={summary.active}
            complete={summary.complete}
            title={t(
              summary.complete
                ? 'common:transfer.saved'
                : summary.active
                  ? 'common:backgroundTransfer.receiving'
                  : 'send:status.paused'
            )}
            label={t('common:transfer.progressLabel')}
            stats={getTransferStats(t, summary, {
              completed: downloads.totals.completedCount,
              total: downloads.fileOffers.length
            })}
          />
        </GlassCard>
      ) : null}

      {downloads.hasFiles ? (
        <RowGroup title={hideFilesTitle ? undefined : t('common:files.files')}>
          {visibleRows.map((row, index) => (
            <DownloadRow
              key={rowKey(row)}
              row={row}
              lockedLabel={
                lockedKeys && isReceiveRowLocked(row, lockedKeys) ? lockedLabel : undefined
              }
              states={downloads.states}
              rates={downloads.rates}
              rateLabelFor={rateLabelFor}
              labelsFor={labelsFor}
              transferActive={downloads.isDownloading}
              inert={pendingLabel !== undefined}
              isFirst={index === 0}
              onResume={resumeFile}
              onPause={pauseFile}
              onOpen={openOffer}
              onPauseFolder={pauseFolder}
              onResumeFolder={resumeFolder}
            />
          ))}
          {rowsFooter}
        </RowGroup>
      ) : null}

      <ReceivedTextGroup
        texts={downloads.textOffers}
        t={t}
        writeText={(content) => {
          lightTap()
          return Clipboard.setStringAsync(content)
        }}
        onOpenLink={(url) => void Linking.openURL(url)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 20
  },
  waitingText: {
    fontSize: 13
  }
})
