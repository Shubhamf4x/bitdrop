import { Button, Modal } from '@bitdrop/components'
import { dismissUpdatePrompt, useUpdateView } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import mascot from '../../../../../../assets/art/bit-parcel.webp'
import { updateViewOptions } from '../../lifecycle/updates'

export function UpdateBanner() {
  const { t } = useTranslation(['common'])
  const view = useUpdateView(t, updateViewOptions)

  return (
    <Modal
      closeLabel={t('common:actions.close')}
      open={view.open}
      size='sm'
      onClose={dismissUpdatePrompt}
    >
      <div className='flex flex-col items-center px-6 pb-1 pt-6 text-center'>
        <img src={mascot} alt='' aria-hidden className='mb-3 w-[150px]' />
        <h2 className='m-0 text-[20px] font-bold text-text-primary'>{view.title}</h2>
        <p className='m-0 mt-1 text-[13px] text-text-secondary'>{view.detail}</p>
        <p className='m-0 mt-2 max-w-[320px] text-[14px] leading-relaxed text-text-muted'>
          {view.message}
        </p>
        <div aria-live='polite' className='text-[13px]'>
          {view.error && <p className='m-0 mt-3 text-danger'>{view.error}</p>}
          {view.progressLabel && (
            <p className='m-0 mt-3 text-text-secondary'>{view.progressLabel}</p>
          )}
        </div>
      </div>

      <div className='flex flex-col gap-2 px-6 pb-6 pt-5'>
        <Button
          variant='primary'
          size='md'
          width='full'
          disabled={view.actionDisabled}
          onClick={view.onAction}
        >
          {view.actionLabel}
        </Button>
        <Button variant='ghost' size='md' width='full' onClick={dismissUpdatePrompt}>
          {view.dismissLabel}
        </Button>
      </div>
    </Modal>
  )
}
