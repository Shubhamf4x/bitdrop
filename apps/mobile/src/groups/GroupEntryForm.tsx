import { Linking, StyleSheet } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { Button, Input, useTheme } from '@bitdrop/components'
import { ClipboardIcon, QrCodeIcon } from '@bitdrop/components/icons'
import {
  getGroupEntryError,
  PLUS_NAME,
  rulesUrl,
  MAX_GROUP_NAME_LEN,
  MAX_MEMBER_NAME_LEN,
  useGroupEntry,
  type GroupEntryMode
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Layout } from '@/src/components'
import { Text } from '@/src/components/ThemedText'

interface GroupEntryFormProps {
  mode: GroupEntryMode
  initialLink: string
  onScan: () => void
  onPlus: () => void
  onDone: (groupId: string) => void
}

type ChangeEvent = { target: { value: string } }

export function GroupEntryForm({ mode, initialLink, onScan, onPlus, onDone }: GroupEntryFormProps) {
  const { t } = useTranslation(['groups', 'common'])
  const { theme } = useTheme()
  const form = useGroupEntry({ mode, initialLink, onDone })
  const title = mode === 'join' ? t('groups:join') : t('groups:create')
  const error = form.error ? getGroupEntryError(t, form.error) : undefined

  const paste = async () => {
    const text = await Clipboard.getStringAsync()
    if (text) form.setLink(text)
  }

  return (
    <Layout hasNativeHeader contentGap={16}>
      {mode === 'join' ? (
        <Input
          label={t('groups:linkPlaceholder')}
          placeholder='bitdrop://group/…'
          autoCapitalize='none'
          disabled={form.busy}
          error={error}
          value={form.link}
          onChange={(event: ChangeEvent) => form.setLink(event.target.value)}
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
          autoCapitalize='sentences'
          autoFocus
          maxLength={MAX_GROUP_NAME_LEN}
          disabled={form.busy}
          error={error}
          value={form.groupName}
          onChange={(event: ChangeEvent) => form.setGroupName(event.target.value)}
        />
      )}
      <Input
        label={t('groups:yourName')}
        autoCapitalize='words'
        maxLength={MAX_MEMBER_NAME_LEN}
        disabled={form.busy}
        value={form.memberName}
        onChange={(event: ChangeEvent) => form.setMemberName(event.target.value)}
      />
      <Text style={[styles.rules, { color: theme.colors.colorTextSecondary }]}>
        {t('groups:rulesAgree')}{' '}
        <Text
          accessibilityRole='link'
          style={[styles.link, { color: theme.colors.colorTextPrimary }]}
          onPress={() => {
            Linking.openURL(rulesUrl).catch(() => {})
          }}
        >
          {t('groups:rules')}
        </Text>
      </Text>
      <Button
        disabled={!form.canSubmit}
        loading={form.busy}
        onClick={() => void form.submit()}
        size='lg'
        variant='primary'
        width='full'
      >
        {title}
      </Button>
      {form.error === 'plus' ? (
        <Button onClick={onPlus} size='lg' variant='secondary' width='full'>
          {PLUS_NAME}
        </Button>
      ) : null}
      {mode === 'join' ? (
        <Button
          disabled={form.busy}
          onClick={onScan}
          size='lg'
          variant='secondary'
          width='full'
          icon={<QrCodeIcon size={18} />}
        >
          {t('groups:scan')}
        </Button>
      ) : null}
    </Layout>
  )
}

const styles = StyleSheet.create({
  rules: { fontSize: 13, lineHeight: 19 },
  link: { fontSize: 13, textDecorationLine: 'underline' }
})
