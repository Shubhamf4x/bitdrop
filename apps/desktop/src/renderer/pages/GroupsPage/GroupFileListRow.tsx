import { memo, type ReactNode } from 'react'
import { Button, LinkRow } from '@bitdrop/components'
import {
  ArrowUpRightIcon,
  CloseIcon,
  DownloadIcon,
  FlagIcon,
  RotateCwIcon,
  TrashIcon
} from '@bitdrop/components/icons'
import {
  getGroupFileRow,
  useGroupStore,
  type GroupFileAction,
  type GroupFileView,
  type GroupView
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'

const ICONS: Record<GroupFileAction, ReactNode> = {
  download: <DownloadIcon size={14} />,
  cancel: <CloseIcon size={14} />,
  open: <ArrowUpRightIcon size={14} />,
  retry: <RotateCwIcon size={14} />
}

interface GroupFileListRowProps {
  groupStatus: GroupView['status']
  isOwner: boolean
  file: GroupFileView
  onAction: (action: GroupFileAction, file: GroupFileView) => void
  onRemove: (file: GroupFileView) => void
  onReport: (file: GroupFileView) => void
}

export const GroupFileListRow = memo(function GroupFileListRow({
  groupStatus,
  isOwner,
  file,
  onAction,
  onRemove,
  onReport
}: GroupFileListRowProps) {
  const { t } = useTranslation(['groups', 'common', 'receive'])
  const progress = useGroupStore((s) => s.progress[file.id])
  const row = getGroupFileRow(t, { status: groupStatus, isOwner }, file, progress)
  const labels: Record<GroupFileAction, string> = {
    download: t('groups:file.download'),
    cancel: t('groups:file.cancel'),
    open: t('receive:actions.open'),
    retry: t('groups:file.retry')
  }
  const { action } = row
  const usable = action && (groupStatus === 'active' || action === 'open')

  return (
    <LinkRow
      file
      standalone
      compact
      label={file.name}
      subtitle={row.subtitle}
      subtitleTone={row.tone}
      progressPercent={row.progressPercent}
      trailing={
        <div className='flex items-center gap-1'>
          {row.canReport ? (
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('groups:report')}
              tooltip={t('groups:report')}
              tooltipSide='left'
              icon={<FlagIcon size={14} />}
              onClick={() => onReport(file)}
            />
          ) : null}
          {row.canRemove ? (
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('groups:file.remove')}
              tooltip={t('groups:file.remove')}
              tooltipSide='left'
              icon={<TrashIcon size={14} />}
              onClick={() => onRemove(file)}
            />
          ) : null}
          {usable ? (
            <Button
              variant='secondary'
              size='sm'
              iconOnly
              aria-label={labels[action]}
              tooltip={labels[action]}
              tooltipSide='left'
              icon={ICONS[action]}
              onClick={() => onAction(action, file)}
            />
          ) : null}
        </div>
      }
    />
  )
})
