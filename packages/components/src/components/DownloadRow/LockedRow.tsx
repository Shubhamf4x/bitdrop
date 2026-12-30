import type { ReceiveRow } from '@bitdrop/domain'
import { LinkRow } from '../LinkRow'
import { FolderIcon } from '../../icons'
import { useTheme } from '../../theme'

interface LockedRowProps {
  row: ReceiveRow
  label: string
  isFirst?: boolean
  compact?: boolean
  standalone?: boolean
}

export function LockedRow({
  row,
  label,
  isFirst = false,
  compact = false,
  standalone = false
}: LockedRowProps) {
  const { theme } = useTheme()
  const isFile = row.kind === 'file'

  return (
    <LinkRow
      file={isFile}
      icon={isFile ? undefined : <FolderIcon size={16} color={theme.colors.colorTextMuted} />}
      muted
      bare={!standalone}
      standalone={standalone}
      compact={compact}
      isFirst={isFirst}
      label={isFile ? row.offer.name : row.name}
      size={isFile ? row.offer.size : row.totalSize}
      subtitle={label}
      subtitleTone='faint'
    />
  )
}
