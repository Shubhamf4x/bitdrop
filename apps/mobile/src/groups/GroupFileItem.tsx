import { memo, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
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
  download: <DownloadIcon size={16} />,
  cancel: <CloseIcon size={16} />,
  open: <ArrowUpRightIcon size={16} />,
  retry: <RotateCwIcon size={16} />
}

interface GroupFileItemProps {
  groupStatus: GroupView['status']
  isOwner: boolean
  file: GroupFileView
  onAction: (action: GroupFileAction, file: GroupFileView) => void
  onRemove: (file: GroupFileView) => void
  onReport: (file: GroupFileView) => void
}

export const GroupFileItem = memo(function GroupFileItem({
  groupStatus,
  isOwner,
  file,
  onAction,
  onRemove,
  onReport
}: GroupFileItemProps) {
  const { t } = useTranslation(['groups', 'common', 'receive'])
  const progress = useGroupStore((s) => s.progress[file.id])
  const row = getGroupFileRow(t, { status: groupStatus, isOwner }, file, progress)
  const { action } = row
  const usable = action && (groupStatus === 'active' || action === 'open')
  const labels: Record<GroupFileAction, string> = {
    download: t('groups:file.download'),
    cancel: t('groups:file.cancel'),
    open: t('receive:actions.open'),
    retry: t('groups:file.retry')
  }

  return (
    <LinkRow
      file
      standalone
      label={file.name}
      subtitle={row.subtitle}
      subtitleTone={row.tone}
      subtitleWrap
      progressPercent={row.progressPercent}
      trailing={
        <View style={styles.actions}>
          {row.canReport ? (
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('groups:report')}
              icon={<FlagIcon size={16} />}
              onClick={() => onReport(file)}
            />
          ) : null}
          {row.canRemove ? (
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('groups:file.remove')}
              icon={<TrashIcon size={16} />}
              onClick={() => onRemove(file)}
            />
          ) : null}
          {usable ? (
            <Button
              variant='secondary'
              size='sm'
              iconOnly
              aria-label={labels[action]}
              icon={ICONS[action]}
              onClick={() => onAction(action, file)}
            />
          ) : null}
        </View>
      }
    />
  )
})

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 }
})
