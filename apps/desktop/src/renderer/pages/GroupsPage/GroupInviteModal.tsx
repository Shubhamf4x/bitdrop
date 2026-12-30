import { Button, Modal } from '@bitdrop/components'
import { CheckIcon, CopyIcon } from '@bitdrop/components/icons'
import { getGroupInviteText, useCopiedFlag, type GroupView } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { QRCode } from '../../components'

interface GroupInviteModalProps {
  open: boolean
  group: GroupView
  onClose: () => void
  onReplaceLink: () => void
}

export function GroupInviteModal({ open, group, onClose, onReplaceLink }: GroupInviteModalProps) {
  const { t } = useTranslation(['groups', 'common', 'send'])
  const { copiedId, flashCopied } = useCopiedFlag()
  const copied = copiedId === group.link

  const copy = async () => {
    await navigator.clipboard.writeText(getGroupInviteText(t, group))
    flashCopied(group.link)
  }

  return (
    <Modal
      closeLabel={t('common:actions.close')}
      open={open}
      title={t('groups:invite')}
      size='lg'
      onClose={onClose}
    >
      <div className='flex flex-col items-center gap-4 px-4 pb-4 pt-1'>
        <QRCode
          value={group.link}
          size={240}
          loadingLabel={t('send:connection.generating')}
          imageLabel={t('groups:invite')}
        />
        <p className='m-0 text-[13px] leading-5 text-text-muted'>{t('groups:inviteHint')}</p>
        <Button
          width='full'
          variant={copied ? 'success' : 'primary'}
          icon={copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
          onClick={() => {
            copy().catch((error) => console.error('GroupInviteModal: copy failed', error))
          }}
        >
          {copied ? t('common:actions.copied') : t('groups:copyLink')}
        </Button>
        {group.isOwner ? (
          <Button width='full' variant='ghost' size='sm' onClick={onReplaceLink}>
            {t('groups:resetLink')}
          </Button>
        ) : null}
      </div>
    </Modal>
  )
}
