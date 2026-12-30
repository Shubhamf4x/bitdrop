import { useEffect, useState, type ChangeEvent } from 'react'
import { MAX_GROUP_NAME_LEN } from '@bitdrop/domain'
import { Button, Input, Modal } from '@bitdrop/components'
import { useTranslation } from '@bitdrop/locales'

interface GroupRenameModalProps {
  open: boolean
  initialName: string
  onClose: () => void
  onRename: (name: string) => void
}

export function GroupRenameModal({ open, initialName, onClose, onRename }: GroupRenameModalProps) {
  const { t } = useTranslation(['groups', 'common'])
  const [name, setName] = useState(initialName)
  const trimmed = name.trim()
  const canSave = trimmed.length > 0 && trimmed !== initialName

  useEffect(() => {
    if (open) setName(initialName)
  }, [open, initialName])

  const save = () => {
    if (canSave) onRename(trimmed)
  }

  return (
    <Modal
      closeLabel={t('common:actions.close')}
      open={open}
      title={t('groups:rename')}
      size='lg'
      onClose={onClose}
    >
      <div className='px-4 pb-2'>
        <Input
          aria-label={t('groups:groupName')}
          maxLength={MAX_GROUP_NAME_LEN}
          value={name}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.currentTarget.value)}
          onKeyDown={(e: { key: string }) => {
            if (e.key === 'Enter') save()
          }}
        />
      </div>
      <div className='flex items-center justify-end gap-2 px-4 pb-4 pt-3'>
        <Button variant='secondary' size='sm' onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button variant='primary' size='sm' disabled={!canSave} onClick={save}>
          {t('common:actions.save')}
        </Button>
      </div>
    </Modal>
  )
}
