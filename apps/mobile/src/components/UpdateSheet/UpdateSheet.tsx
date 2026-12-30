import { Modal, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, useTheme } from '@bitdrop/components'
import { dismissUpdatePrompt, useUpdateView } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { updateViewOptions } from '@/src/lifecycle/updates'
import { Mascot } from '../Mascot'
import { Text } from '../ThemedText'

export function UpdateSheet() {
  const { t } = useTranslation(['common'])
  const { theme } = useTheme()
  const c = theme.colors
  const insets = useSafeAreaInsets()
  const view = useUpdateView(t, updateViewOptions)

  return (
    <Modal
      visible={view.open}
      animationType='slide'
      presentationStyle='pageSheet'
      onRequestClose={dismissUpdatePrompt}
    >
      <View style={[styles.root, { backgroundColor: c.colorBackground }]}>
        <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 24 }]}>
          <Mascot pose='parcel' width={190} />
          <Text style={[styles.title, { color: c.colorTextPrimary }]}>{view.title}</Text>
          <Text style={[styles.detail, { color: c.colorTextSecondary }]}>{view.detail}</Text>
          <Text style={[styles.message, { color: c.colorTextMuted }]}>{view.message}</Text>
          {view.progressLabel ? (
            <View style={styles.progress}>
              <View style={[styles.track, { backgroundColor: c.colorSurfaceSecondary }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      backgroundColor: c.colorTextPrimary,
                      width: `${Math.round((view.progress ?? 0) * 100)}%`
                    }
                  ]}
                />
              </View>
              <Text
                accessibilityLiveRegion='polite'
                style={[styles.status, { color: c.colorTextSecondary }]}
              >
                {view.progressLabel}
              </Text>
            </View>
          ) : null}
          {view.error ? (
            <Text
              accessibilityLiveRegion='polite'
              style={[styles.status, { color: c.colorDanger }]}
            >
              {view.error}
            </Text>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 28) }]}>
          <Button
            variant='primary'
            size='lg'
            width='full'
            disabled={view.actionDisabled}
            onClick={view.onAction}
          >
            {view.actionLabel}
          </Button>
          <Button variant='ghost' size='lg' width='full' onClick={dismissUpdatePrompt}>
            {view.dismissLabel}
          </Button>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 24
  },
  title: {
    fontSize: 25,
    lineHeight: 32,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 20
  },
  detail: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6 },
  message: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 14, maxWidth: 320 },
  progress: { alignSelf: 'stretch', marginTop: 24 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  status: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 8 }
})
