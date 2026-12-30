import { StyleSheet, View } from 'react-native'
import { MenuItem, useTheme } from '@bitdrop/components'
import { LogOutIcon, PencilIcon, UsersIcon } from '@bitdrop/components/icons'
import { useTranslation } from '@bitdrop/locales'
import { BottomSheet } from '@/src/components'

interface GroupActionsSheetProps {
  open: boolean
  onClose: () => void
  onPeople: () => void
  onRename?: () => void
  onLeave: () => void
}

export function GroupActionsSheet({
  open,
  onClose,
  onPeople,
  onRename,
  onLeave
}: GroupActionsSheetProps) {
  const { t } = useTranslation(['groups'])
  const { theme } = useTheme()
  const c = theme.colors

  return (
    <BottomSheet open={open} onClose={onClose} sheetStyle={styles.sheet}>
      <View style={styles.list}>
        <MenuItem
          chevron={false}
          icon={<UsersIcon size={19} color={c.colorTextSecondary} />}
          label={t('groups:people')}
          onPress={onPeople}
        />
        {onRename ? (
          <MenuItem
            chevron={false}
            icon={<PencilIcon size={19} color={c.colorTextSecondary} />}
            label={t('groups:rename')}
            onPress={onRename}
          />
        ) : null}
        <MenuItem
          isLast
          chevron={false}
          tone='danger'
          icon={<LogOutIcon size={19} color={c.colorDanger} />}
          label={t('groups:leave')}
          onPress={onLeave}
        />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  sheet: { paddingBottom: 32, gap: 12 },
  list: { overflow: 'hidden' }
})
