import { formatFileSize } from '../format'
import type { Translate } from '../i18n'
import { useGroupStore } from '../groups/groupStore'
import { getGroupActivity } from '../groups/groupUi'
import { useTransferStore } from '../transfer/store'
import {
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  openUpdatePrompt,
  useUpdateStore,
  type UpdateFailure,
  type UpdateState
} from './updateStore'

export interface UpdateView {
  rowLabel: string
  rowSubtitle?: string
  rowBusy: boolean
  title: string
  detail: string
  message: string
  error?: string
  progress: number | null
  progressLabel?: string
  actionLabel: string
  actionDisabled: boolean
  dismissLabel: string
}

export interface UpdateViewOptions {
  installLabelKey: string
  installMessageKey: string
  installFailedKey: string
  transferActive: boolean
}

export function describeUpdate(
  state: UpdateState,
  t: Translate,
  options: UpdateViewOptions
): UpdateView {
  const { phase, update, progress, failure } = state
  const failures: Record<UpdateFailure, string> = {
    check: 'common:update.checkFailed',
    download: 'common:update.downloadFailed',
    install: options.installFailedKey
  }
  const error = failure ? t(failures[failure]) : undefined
  const downloaded = phase === 'ready' || phase === 'installing'
  const percent = progress === null ? '' : ` ${Math.floor(progress * 100)}%`
  const downloading = `${t('common:update.downloading')}${percent}`
  const available = update ? t('common:update.versionAvailable', { version: update.version }) : ''

  const subtitles: Record<UpdateState['phase'], string | undefined> = {
    idle: undefined,
    checking: t('common:update.checking'),
    upToDate: t('common:update.upToDate'),
    available,
    downloading,
    ready: t('common:update.ready'),
    installing: t('common:update.ready')
  }

  const messageKey = () => {
    if (!downloaded) return 'common:update.description'
    return options.transferActive ? 'common:update.finishTransfer' : options.installMessageKey
  }

  return {
    rowLabel: t('common:update.check'),
    rowSubtitle: error ?? subtitles[phase],
    rowBusy: phase === 'checking',
    title: t(downloaded ? 'common:update.ready' : 'common:update.available'),
    detail: update
      ? `${t('common:labels.version')} ${update.version} · ${formatFileSize(update.size)}`
      : '',
    message: t(messageKey()),
    error,
    progress,
    progressLabel: phase === 'downloading' ? downloading : undefined,
    actionLabel: t(downloaded ? options.installLabelKey : 'common:update.updateNow'),
    actionDisabled:
      phase === 'downloading' || phase === 'installing' || (downloaded && options.transferActive),
    dismissLabel: t(phase === 'downloading' ? 'common:actions.close' : 'common:update.notNow')
  }
}

export function useUpdateView(
  t: Translate,
  options: Omit<UpdateViewOptions, 'transferActive'>
): UpdateView & { open: boolean; onRowPress: () => void; onAction: () => void } {
  const state = useUpdateStore()
  const sessionActive = useTransferStore((s) => s.role !== null || s.draftPhase === 'preparing')
  const groupActive = useGroupStore((s) => getGroupActivity(s).active)
  const transferActive = sessionActive || groupActive
  const promptVisible = state.prompt === 'manual' || (state.prompt === 'auto' && !transferActive)

  const onRowPress = () => {
    if (state.update && !(state.phase === 'available' && state.failure === 'check')) {
      openUpdatePrompt()
      return
    }
    checkForUpdates({ manual: true }).catch(console.warn)
  }

  const onAction = () => {
    const action = state.phase === 'ready' ? installUpdate : downloadUpdate
    action().catch(console.warn)
  }

  return {
    ...describeUpdate(state, t, { ...options, transferActive }),
    open: state.update !== null && promptVisible,
    onRowPress,
    onAction
  }
}
