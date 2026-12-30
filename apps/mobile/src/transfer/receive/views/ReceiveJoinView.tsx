import React from 'react'
import { StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { Button, Input } from '@bitdrop/components'
import { ClipboardIcon, DownloadIcon } from '@bitdrop/components/icons'
import { useTranslation } from '@bitdrop/locales'

interface ReceiveJoinViewProps {
  joinCode: string
  onJoinCodeChange: (value: string) => void
  joinCodeError?: string
  isLoading: boolean
  onConnect: () => void
}

export function ReceiveJoinView({
  joinCode,
  onJoinCodeChange,
  joinCodeError,
  isLoading,
  onConnect
}: ReceiveJoinViewProps) {
  const { t } = useTranslation(['receive', 'common'])
  const trimmed = joinCode.trim()
  const canConnect = trimmed.length > 0 && !isLoading

  const handlePaste = async () => {
    const text = await Clipboard.getStringAsync()
    if (text) onJoinCodeChange(text)
  }

  return (
    <View style={styles.container}>
      <View style={styles.codeForm}>
        <Input
          aria-label={t('receive:form.codeLabel')}
          disabled={isLoading}
          error={joinCodeError}
          onChange={(e: { target: { value: string } }) => onJoinCodeChange(e.target.value)}
          placeholder={t('receive:form.codePlaceholder')}
          trailing={
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('common:actions.paste')}
              disabled={isLoading}
              onClick={() => {
                handlePaste().catch(() => {})
              }}
              icon={<ClipboardIcon size={16} />}
            />
          }
          type='text'
          value={joinCode}
        />

        <Button
          disabled={!canConnect}
          onClick={onConnect}
          variant='secondary'
          size='lg'
          width='full'
          icon={<DownloadIcon size={18} />}
        >
          {isLoading ? t('common:actions.connecting') : t('common:actions.connect')}
        </Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    gap: 16
  },
  codeForm: {
    gap: 10
  }
})
