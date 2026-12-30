import { Button, LinkRow, Modal, useTheme } from '@bitdrop/components'
import { BanIcon, FlagIcon, TrashIcon, deviceIcon } from '@bitdrop/components/icons'
import type { GroupMemberView, GroupView } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'

interface GroupPeopleModalProps {
  open: boolean
  group: GroupView
  onClose: () => void
  onRemove: (member: GroupMemberView) => void
  onBlock: (member: GroupMemberView) => void
  onReport: (member: GroupMemberView) => void
}

export function GroupPeopleModal({
  open,
  group,
  onClose,
  onRemove,
  onBlock,
  onReport
}: GroupPeopleModalProps) {
  const { t } = useTranslation(['groups', 'common'])
  const { theme } = useTheme()

  return (
    <Modal
      closeLabel={t('common:actions.close')}
      open={open}
      title={t('groups:people')}
      size='lg'
      onClose={onClose}
    >
      <div className='flex max-h-[380px] flex-col gap-1.5 overflow-y-auto px-4 pb-4'>
        {group.members.map((member) => {
          const Icon = deviceIcon(member.deviceType)
          const removable = group.isOwner && group.status === 'active' && !member.isMe
          return (
            <LinkRow
              key={member.key}
              standalone
              compact
              icon={<Icon size={16} color={theme.colors.colorTextSecondary} />}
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
                  <div className='flex items-center gap-1'>
                    <Button
                      variant='ghost'
                      size='sm'
                      iconOnly
                      aria-label={t('groups:report')}
                      tooltip={t('groups:report')}
                      tooltipSide='left'
                      icon={<FlagIcon size={14} />}
                      onClick={() => onReport(member)}
                    />
                    <Button
                      variant='ghost'
                      size='sm'
                      iconOnly
                      aria-label={t(member.isBlocked ? 'groups:unblock' : 'groups:block')}
                      tooltip={t(member.isBlocked ? 'groups:unblock' : 'groups:block')}
                      tooltipSide='left'
                      icon={<BanIcon size={14} />}
                      onClick={() => onBlock(member)}
                    />
                    {removable ? (
                      <Button
                        variant='ghost'
                        size='sm'
                        iconOnly
                        aria-label={t('groups:removePerson')}
                        tooltip={t('groups:removePerson')}
                        tooltipSide='left'
                        icon={<TrashIcon size={14} />}
                        onClick={() => onRemove(member)}
                      />
                    ) : null}
                  </div>
                )
              }
            />
          )
        })}
      </div>
    </Modal>
  )
}
