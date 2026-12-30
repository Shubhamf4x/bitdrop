import type { TransferSummary } from '../transfer/summary'
import { getFolderTransferRate } from './downloadModel'
import type { ReceiveDownloads } from './useReceiveDownloads'

export function summarizeReceive(downloads: ReceiveDownloads): TransferSummary | null {
  const { totals, fileOffers, states, rates, isDownloading, allDownloaded } = downloads
  if (!isDownloading && totals.bytesTransferred === 0) return null

  return {
    bytesTransferred: totals.bytesTransferred,
    totalBytes: totals.totalBytes,
    percent: totals.percent,
    rate: isDownloading ? getFolderTransferRate(fileOffers, states, rates) : {},
    active: isDownloading,
    complete: allDownloaded
  }
}
