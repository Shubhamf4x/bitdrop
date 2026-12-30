import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button, useTheme } from '@bitdrop/components'
import { InfoIcon } from '@bitdrop/components/icons'
import { NATIVE_RELAY_MAX_LABEL } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Text } from '@/src/components/ThemedText'
import { TryDirectSheet } from './TryDirectSheet'

interface RelayLimitNoteProps {
  onTryAgain?: () => void
}

export function RelayLimitNote({ onTryAgain }: RelayLimitNoteProps) {
  const { t } = useTranslation(['receive'])
  const { theme } = useTheme()
  const c = theme.colors
  const [isDirectOpen, setIsDirectOpen] = useState(false)

  return (
    <View style={[styles.note, { borderTopColor: c.colorBorderPrimary }]}>
      <Button
        variant='ghost'
        size='xs'
        iconOnly
        aria-label={t('receive:relayLimit.directTitle')}
        icon={<InfoIcon size={18} />}
        onClick={() => setIsDirectOpen(true)}
      />
      <Text numberOfLines={1} style={[styles.text, { color: c.colorTextMuted }]}>
        {t('receive:relayLimit.free', { limit: NATIVE_RELAY_MAX_LABEL })}
      </Text>
      <TryDirectSheet
        open={isDirectOpen}
        onClose={() => setIsDirectOpen(false)}
        onTryAgain={onTryAgain}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth
  },
  text: { flex: 1, fontSize: 14, lineHeight: 18 }
})
