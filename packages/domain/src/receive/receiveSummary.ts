import { OVERALL_RATE_KEY } from '../transfer/rate'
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
    rate: isDownloading
      ? (rates[OVERALL_RATE_KEY] ?? getFolderTransferRate(fileOffers, states, rates))
      : {},
    active: isDownloading,
    complete: allDownloaded
  }
}
