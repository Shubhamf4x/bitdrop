import type { Translate } from './i18n'
import type { TransferRate } from './transfer/rate'

const SIZE_UNITS = ['KB', 'MB', 'GB', 'TB']

export type InviteStatus = 'inviting' | 'sent' | 'offline'

export function formatItemsCount(fileCount: number, textCount: number, t: Translate): string {
  if (fileCount > 0 && textCount > 0)
    return t('common:files.items', { count: fileCount + textCount })
  if (textCount > 0) return t('common:files.texts', { count: textCount })
  return t('common:files.count', { count: fileCount })
}

export function formatSendButtonLabel(fileCount: number, textCount: number, t: Translate): string {
  if (fileCount > 0 && textCount > 0)
    return t('send:actions.sendItems', { count: fileCount + textCount })
  if (textCount > 0) return t('send:actions.sendTexts', { count: textCount })
  return t('send:actions.sendFiles', { count: fileCount })
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  let value = bytes / 1024
  let unit = 0
  while (unit < SIZE_UNITS.length - 1 && Number(value.toFixed(1)) >= 1024) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(1)} ${SIZE_UNITS[unit]}`
}

export function formatTransferSpeed(bytesPerSecond: number): string {
  return `${formatFileSize(Math.round(bytesPerSecond))}/s`
}

const PRECISE_MINUTES_BELOW = 10

export function formatDuration(seconds: number, t: Translate): string {
  const total = Math.max(1, Math.round(seconds))
  if (total < 60) return t('common:transfer.durationSeconds', { seconds: total })

  const minutes = Math.floor(total / 60)
  if (minutes < 60) {
    const restSeconds = total % 60
    return minutes < PRECISE_MINUTES_BELOW && restSeconds > 0
      ? t('common:transfer.durationMinutesSeconds', { minutes, seconds: restSeconds })
      : t('common:transfer.durationMinutes', { minutes })
  }

  const hours = Math.floor(minutes / 60)
  const restMinutes = minutes % 60
  return restMinutes > 0
    ? t('common:transfer.durationHoursMinutes', { hours, minutes: restMinutes })
    : t('common:transfer.durationHours', { hours })
}

export function formatTransferRate(
  rate: TransferRate | undefined,
  t: Translate
): string | undefined {
  if (!rate?.bytesPerSecond) return undefined

  const speed = formatTransferSpeed(rate.bytesPerSecond)
  if (rate.etaSeconds === undefined) return speed
  return `${speed} · ${t('common:transfer.timeLeft', { duration: formatDuration(rate.etaSeconds, t) })}`
}

export function formatRelativeTime(timestamp: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - timestamp)
  const minutes = Math.floor(diff / 60_000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}
