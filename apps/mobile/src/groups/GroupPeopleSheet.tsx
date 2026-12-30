import { ScrollView, StyleSheet, View } from 'react-native'
import { Button, LinkRow, useTheme } from '@bitdrop/components'
import { BanIcon, FlagIcon, TrashIcon, deviceIcon } from '@bitdrop/components/icons'
import type { GroupMemberView, GroupView } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { BottomSheet } from '@/src/components'

interface GroupPeopleSheetProps {
  open: boolean
  group: GroupView
  onClose: () => void
  onRemove: (member: GroupMemberView) => void
  onBlock: (member: GroupMemberView) => void
  onReport: (member: GroupMemberView) => void
}

export function GroupPeopleSheet({
  open,
  group,
  onClose,
  onRemove,
  onBlock,
  onReport
}: GroupPeopleSheetProps) {
  const { t } = useTranslation(['groups'])
  const { theme } = useTheme()

  return (
    <BottomSheet open={open} onClose={onClose} title={t('groups:people')}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {group.members.map((member) => {
          const Icon = deviceIcon(member.deviceType)
          const removable = group.isOwner && group.status === 'active' && !member.isMe
          return (
            <LinkRow
              key={member.key}
              standalone
              icon={<Icon size={18} color={theme.colors.colorTextSecondary} />}
              label={member.name || t('groups:someone')}
              subtitle={[
                member.isMe ? t('groups:you') : null,
                member.isOwner ? t('groups:owner') : null,
                member.isBlocked ? t('groups:blocked') : null,
                member.online ? t('groups:isOnline') : t('groups:isOffline')
              ]
                .filter(Boolean)
                .join(' · ')}
              subtitleTone={member.online ? 'success' : 'faint'}
              trailing={
                member.isMe ? null : (
                  <View style={styles.actions}>
                    <Button
                      variant='ghost'
                      size='sm'
                      iconOnly
                      aria-label={t('groups:report')}
                      icon={<FlagIcon size={16} />}
                      onClick={() => onReport(member)}
                    />
                    <Button
                      variant='ghost'
                      size='sm'
                      iconOnly
                      aria-label={t(member.isBlocked ? 'groups:unblock' : 'groups:block')}
                      icon={<BanIcon size={16} />}
                      onClick={() => onBlock(member)}
                    />
                    {removable ? (
                      <Button
                        variant='ghost'
                        size='sm'
                        iconOnly
                        aria-label={t('groups:removePerson')}
                        icon={<TrashIcon size={16} />}
                        onClick={() => onRemove(member)}
                      />
                    ) : null}
                  </View>
                )
              }
            />
          )
        })}
      </ScrollView>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center' },
  scroll: { maxHeight: 420 },
  list: { gap: 8, paddingHorizontal: 16 }
})
