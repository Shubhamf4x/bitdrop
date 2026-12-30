import type { Translate } from '../i18n'
import { formatDuration, formatFileSize, formatTransferSpeed } from '../format'
import { toProgressPercent, type TransferProgress, type TransferRate } from './rate'

const UNKNOWN = '—'

export interface TransferSummary extends TransferProgress {
  percent: number
  rate: TransferRate
  active: boolean
  complete: boolean
}

export interface TransferSummaryStat {
  key: string
  label: string
  value: string
}

export function summarizeSend(
  progress: Record<string, TransferProgress>,
  rates: Record<string, TransferRate>,
  finishedCount: number,
  totalBytes: number
): TransferSummary | null {
  const keys = Object.keys(progress)

  if (keys.length === 0) {
    if (finishedCount === 0 || totalBytes === 0) return null
    const bytes = totalBytes * finishedCount
    return {
      bytesTransferred: bytes,
      totalBytes: bytes,
      percent: 100,
      rate: {},
      active: false,
      complete: true
    }
  }

  let bytesTransferred = 0
  let total = 0
  let bytesPerSecond: number | undefined
  let etaSeconds: number | undefined

  for (const key of keys) {
    bytesTransferred += progress[key].bytesTransferred
    total += progress[key].totalBytes
    const rate = rates[key]
    if (rate?.bytesPerSecond !== undefined) {
      bytesPerSecond = (bytesPerSecond ?? 0) + rate.bytesPerSecond
    }
    if (rate?.etaSeconds !== undefined) {
      etaSeconds = Math.max(etaSeconds ?? 0, rate.etaSeconds)
    }
  }

  return {
    bytesTransferred,
    totalBytes: total,
    percent: toProgressPercent(bytesTransferred, total),
    rate: { bytesPerSecond, etaSeconds },
    active: true,
    complete: false
  }
}

export function getTransferStats(
  t: Translate,
  summary: TransferSummary,
  files?: { completed: number; total: number }
): TransferSummaryStat[] {
  const { rate } = summary
  const stats: TransferSummaryStat[] = []

  if (summary.active) {
    stats.push(
      {
        key: 'speed',
        label: t('common:transfer.speed'),
        value:
          rate.bytesPerSecond === undefined ? UNKNOWN : formatTransferSpeed(rate.bytesPerSecond)
      },
      {
        key: 'remaining',
        label: t('common:transfer.remaining'),
        value: rate.etaSeconds === undefined ? UNKNOWN : formatDuration(rate.etaSeconds, t)
      }
    )
  }

  stats.push({
    key: 'transferred',
    label: t('common:transfer.transferred'),
    value: `${formatFileSize(summary.bytesTransferred)} / ${formatFileSize(summary.totalBytes)}`
  })

  if (files) {
    stats.push({
      key: 'files',
      label: t('common:transfer.files'),
      value: `${files.completed} / ${files.total}`
    })
  }

  return stats
}
