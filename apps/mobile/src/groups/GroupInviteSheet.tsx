import { Share, StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import QRCode from 'react-native-qrcode-svg'
import { Button, qrColors, useTheme } from '@bitdrop/components'
import { CheckIcon, CopyIcon, ShareIcon } from '@bitdrop/components/icons'
import { getGroupInviteText, useCopiedFlag, type GroupView } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { BottomSheet } from '@/src/components'
import { Text } from '@/src/components/ThemedText'

interface GroupInviteSheetProps {
  open: boolean
  group: GroupView
  onClose: () => void
  onReplaceLink: () => void
}

export function GroupInviteSheet({ open, group, onClose, onReplaceLink }: GroupInviteSheetProps) {
  const { t } = useTranslation(['groups', 'common', 'send'])
  const { theme } = useTheme()
  const { copiedId, flashCopied } = useCopiedFlag()
  const copied = copiedId === group.link
  const message = getGroupInviteText(t, group)

  const copy = async () => {
    await Clipboard.setStringAsync(message)
    flashCopied(group.link)
  }

  return (
    <BottomSheet open={open} onClose={onClose} title={t('groups:invite')} sheetStyle={styles.sheet}>
      <View style={styles.body}>
        <View style={[styles.code, { backgroundColor: qrColors.background }]}>
          <QRCode
            value={group.link}
            size={210}
            backgroundColor={qrColors.background}
            color={qrColors.module}
          />
        </View>
        <Text style={[styles.hint, { color: theme.colors.colorTextMuted }]}>
          {t('groups:inviteHint')}
        </Text>
        <Button
          size='lg'
          variant='primary'
          width='full'
          icon={<ShareIcon size={18} />}
          onClick={() => {
            Share.share({ message }).catch((error) =>
              console.warn('GroupInviteSheet: share failed', error)
            )
          }}
        >
          {t('send:connection.shareLink')}
        </Button>
        <Button
          size='lg'
          variant={copied ? 'success' : 'secondary'}
          width='full'
          icon={copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
          onClick={() => {
            copy().catch((error) => console.warn('GroupInviteSheet: copy failed', error))
          }}
        >
          {copied ? t('common:actions.copied') : t('groups:copyLink')}
        </Button>
        {group.isOwner ? (
          <Button size='md' variant='ghost' width='full' onClick={onReplaceLink}>
            {t('groups:resetLink')}
          </Button>
        ) : null}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  sheet: { paddingBottom: 40, gap: 12 },
  body: { gap: 12, paddingHorizontal: 16, alignItems: 'center' },
  code: { padding: 16, borderRadius: 12 },
  hint: { fontSize: 13, lineHeight: 19, textAlign: 'center' }
})
