import { memo } from 'react'
import { OnboardingArt, useTheme } from '@bitdrop/components'
import { useTranslation } from '@bitdrop/locales'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/src/components/ThemedText'
import type { OnboardingStepKind } from '@bitdrop/domain'

interface SlideViewProps {
  kind: OnboardingStepKind
  width: number
}

export const SlideView = memo(function SlideView({ kind, width }: SlideViewProps) {
  const { t } = useTranslation(['onboarding'])
  const { theme } = useTheme()
  const c = theme.colors

  const copy = (
    <View style={styles.copy}>
      <Text style={[styles.title, styles.centered, { color: c.colorTextPrimary }]}>
        {t(`onboarding:steps.${kind}.title`)}
      </Text>
      <Text style={[styles.description, styles.centered, { color: c.colorTextSecondary }]}>
        {t(`onboarding:steps.${kind}.description`)}
      </Text>
    </View>
  )

  const art = (
    <View style={styles.artArea}>
      <OnboardingArt kind={kind} />
    </View>
  )

  return (
    <View style={[styles.slide, { width }]}>
      {copy}
      {art}
    </View>
  )
})

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    paddingHorizontal: 20
  },
  copy: {
    paddingTop: 36,
    paddingBottom: 8,
    paddingHorizontal: 16
  },
  artArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: 25,
    fontWeight: '600',
    letterSpacing: -0.2,
    lineHeight: 32
  },
  description: {
    marginTop: 14,
    fontSize: 15,
    lineHeight: 21
  },
  centered: {
    textAlign: 'center'
  }
})
