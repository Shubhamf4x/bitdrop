import { useState, type ChangeEvent } from 'react'
import { Button, Input } from '@bitdrop/components'
import { ClipboardIcon, DownloadIcon, QrCodeIcon } from '@bitdrop/components/icons'
import {
  extractGroupLink,
  extractJoinCode,
  getDisplayError,
  getTransferErrorCode,
  joinSession,
  offerGroupLink,
  TRANSFER_ERROR_CODES,
  type TransferErrorCode,
  useTransferStore
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { bridgeApi } from '../../api/bridgeApi'
import { PlanetScene } from '../../components/PlanetScene'
import { WebcamScanView } from './WebcamScanView'

export function ReceiveJoinView() {
  const { t } = useTranslation(['receive', 'common', 'errors'])
  const [joinKey, setJoinKey] = useState('')
  const [showValidation, setShowValidation] = useState(false)
  const [isJoining, setIsJoining] = useState(false)
  const [localErrorCode, setLocalErrorCode] = useState<TransferErrorCode | null>(null)
  const [mode, setMode] = useState<'paste' | 'scan'>('paste')
  const storeErrorCode = useTransferStore((s) => s.errorCode)
  const displayStoreError = getDisplayError(t, storeErrorCode, {
    invalidTopicKey: 'receive:errors.invalidKey'
  })

  if (mode === 'scan') {
    return <WebcamScanView onCancel={() => setMode('paste')} />
  }

  const trimmedJoinKey = joinKey.trim()
  const joinCode = extractJoinCode(joinKey)
  const joinKeyError =
    showValidation && trimmedJoinKey.length > 0 && !joinCode
      ? t('receive:errors.invalidKey')
      : (getDisplayError(t, localErrorCode, { invalidTopicKey: 'receive:errors.invalidKey' }) ??
        displayStoreError ??
        undefined)

  const join = async () => {
    const groupLink = extractGroupLink(joinKey)
    if (groupLink) {
      offerGroupLink(groupLink)
      return
    }
    setShowValidation(true)
    if (!joinCode) return
    try {
      setIsJoining(true)
      setLocalErrorCode(null)
      await joinSession(joinCode)
    } catch (error) {
      setIsJoining(false)
      setLocalErrorCode(getTransferErrorCode(error, TRANSFER_ERROR_CODES.joinFailed))
    }
  }

  const pasteCode = async () => {
    const text = await bridgeApi.clipboardReadText()
    if (!text) return
    setJoinKey(text)
    if (showValidation) setShowValidation(false)
    if (localErrorCode) setLocalErrorCode(null)
  }

  return (
    <div className='flex h-full w-full flex-col'>
      <PlanetScene pose='parcel' />
      <p className='m-0 mb-4 text-[14px] leading-6 text-text-secondary'>
        {t('receive:page.join.description')}
      </p>

      <Input
        aria-label={t('receive:form.codeLabel')}
        autoCapitalize='none'
        autoComplete='off'
        disabled={isJoining}
        error={joinKeyError}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          setJoinKey(e.currentTarget.value)
          if (showValidation) setShowValidation(false)
          if (localErrorCode) setLocalErrorCode(null)
        }}
        placeholder={t('receive:form.codePlaceholder')}
        spellCheck={false}
        trailing={
          <Button
            variant='ghost'
            size='sm'
            iconOnly
            aria-label={t('common:actions.paste')}
            disabled={isJoining}
            onClick={() => {
              pasteCode().catch(() => {})
            }}
            icon={<ClipboardIcon size={16} />}
          />
        }
        type='text'
        value={joinKey}
      />

      <div className='mt-4 flex justify-end'>
        <Button
          disabled={isJoining}
          onClick={() => void join()}
          size='md'
          variant='secondary'
          icon={<DownloadIcon size={16} />}
        >
          {isJoining ? t('common:actions.connecting') : t('common:actions.connect')}
        </Button>
      </div>

      <div className='mt-auto flex justify-center pb-8'>
        <Button
          disabled={isJoining}
          onClick={() => setMode('scan')}
          size='lg'
          variant='primary'
          icon={<QrCodeIcon size={18} />}
        >
          {t('receive:actions.scanOrImportQr')}
        </Button>
      </div>
    </div>
  )
}
