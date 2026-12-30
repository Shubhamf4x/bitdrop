import { useCallback, type ReactNode } from 'react'
import {
  DownloadRow,
  ReceivedTextGroup,
  RowGroup,
  TransferDashboard,
  rowKey
} from '@bitdrop/components'
import { useTranslation } from '@bitdrop/locales'
import {
  formatTransferRate,
  getDownloadRowLabels,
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
import { TransferActionGroup } from '../../components'
import { bridgeApi } from '../../api/bridgeApi'

function openSavedFile(filePath: string): void {
  bridgeApi
    .openFile(filePath)
    .then((err) => {
      if (err) console.error('ReceiveFileList: failed to open', filePath, err)
    })
    .catch((err) => console.error('ReceiveFileList: failed to open', filePath, err))
}

function openSavedOffer(_offer: ReceiveFileOffer, savedTo: string): void {
  openSavedFile(savedTo)
}

interface ReceiveFileListProps {
  pendingLabel?: string
  hideFilesTitle?: boolean
  footer?: ReactNode
  rows?: ReceiveRow[]
  lockedKeys?: ReadonlySet<string>
  rowsFooter?: ReactNode
}

export function ReceiveFileList({
  pendingLabel,
  hideFilesTitle,
  footer,
  rows,
  lockedKeys,
  rowsFooter
}: ReceiveFileListProps) {
  const { t } = useTranslation(['receive', 'common', 'errors', 'send'])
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
  const pauseFolder = useStableCallback(actions.pauseFolder)
  const resumeFolder = useStableCallback(actions.resumeFolder)

  return (
    <div className='flex h-full min-h-0 w-full flex-1 flex-col'>
      <div className='flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-1'>
        {summary ? (
          <div className='glass shrink-0 rounded-2xl p-5'>
            <TransferDashboard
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
          </div>
        ) : null}
        {visibleRows.length > 0 ? (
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
                compact
                onResume={actions.resumeFile}
                onPause={actions.pauseFile}
                onOpen={openSavedOffer}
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
          writeText={(content) => navigator.clipboard.writeText(content)}
          onOpenLink={(url) =>
            bridgeApi.openExternalUrl(url).catch((err: unknown) => {
              console.error('ReceiveFileList: open link failed', err)
            })
          }
        />
      </div>

      {footer ? (
        <div className='mt-4 shrink-0'>
          <TransferActionGroup>{footer}</TransferActionGroup>
        </div>
      ) : null}
    </div>
  )
}
