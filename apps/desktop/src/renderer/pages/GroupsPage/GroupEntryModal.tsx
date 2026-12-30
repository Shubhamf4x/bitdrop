import type { ChangeEvent } from 'react'
import { Button, Input, Modal } from '@bitdrop/components'
import { ClipboardIcon } from '@bitdrop/components/icons'
import {
  getGroupEntryError,
  MAX_GROUP_NAME_LEN,
  MAX_MEMBER_NAME_LEN,
  rulesUrl,
  useGroupEntry,
  type GroupEntryMode
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { bridgeApi } from '../../api/bridgeApi'

interface GroupEntryModalProps {
  mode: GroupEntryMode | null
  initialLink?: string
  onClose: () => void
  onDone: (groupId: string) => void
}

export function GroupEntryModal({ mode, initialLink, onClose, onDone }: GroupEntryModalProps) {
  const { t } = useTranslation(['groups', 'common'])
  const form = useGroupEntry({ mode, initialLink, onDone })
  const title = mode === 'join' ? t('groups:join') : t('groups:create')
  const error = form.error ? getGroupEntryError(t, form.error) : undefined
  const submitOnEnter = (event: { key: string }) => {
    if (event.key === 'Enter') void form.submit()
  }

  const paste = async () => {
    const text = await bridgeApi.clipboardReadText()
    if (text) form.setLink(text)
  }

  return (
    <Modal
      closeLabel={t('common:actions.close')}
      open={mode !== null}
      title={title}
      size='lg'
      onClose={onClose}
    >
      <div className='flex flex-col gap-4 px-4 pb-2'>
        {mode === 'join' ? (
          <Input
            label={t('groups:linkPlaceholder')}
            placeholder='bitdrop://group/…'
            autoComplete='off'
            spellCheck={false}
            disabled={form.busy}
            error={error}
            value={form.link}
            onChange={(e: ChangeEvent<HTMLInputElement>) => form.setLink(e.currentTarget.value)}
            onKeyDown={submitOnEnter}
            trailing={
              <Button
                variant='ghost'
                size='sm'
                iconOnly
                aria-label={t('common:actions.paste')}
                disabled={form.busy}
                icon={<ClipboardIcon size={16} />}
                onClick={() => {
                  paste().catch(() => {})
                }}
              />
            }
          />
        ) : (
          <Input
            label={t('groups:groupName')}
            autoComplete='off'
            maxLength={MAX_GROUP_NAME_LEN}
            disabled={form.busy}
            error={error}
            value={form.groupName}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              form.setGroupName(e.currentTarget.value)
            }
            onKeyDown={submitOnEnter}
          />
        )}
        <Input
          label={t('groups:yourName')}
          autoComplete='off'
          maxLength={MAX_MEMBER_NAME_LEN}
          disabled={form.busy}
          value={form.memberName}
          onChange={(e: ChangeEvent<HTMLInputElement>) => form.setMemberName(e.currentTarget.value)}
          onKeyDown={submitOnEnter}
        />
        <p className='m-0 text-[13px] leading-5 text-text-secondary'>
          {t('groups:rulesAgree')}{' '}
          <button
            type='button'
            className='cursor-pointer border-0 bg-transparent p-0 text-[13px] text-text-primary underline'
            onClick={() => {
              bridgeApi.openExternalUrl(rulesUrl).catch(console.error)
            }}
          >
            {t('groups:rules')}
          </button>
        </p>
      </div>
      <div className='flex items-center justify-end gap-2 px-4 pb-4 pt-3'>
        <Button variant='secondary' size='sm' onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          variant='primary'
          size='sm'
          disabled={!form.canSubmit}
          loading={form.busy}
          onClick={() => void form.submit()}
        >
          {title}
        </Button>
      </div>
    </Modal>
  )
}
