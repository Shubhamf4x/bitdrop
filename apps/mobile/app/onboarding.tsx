import { useCallback, useRef, useState } from 'react'
import { Button, NightSky, SegmentedProgress, ThemeType, useTheme } from '@bitdrop/components'
import { onboardingStepKinds, type OnboardingStepKind } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { useRouter } from 'expo-router'
import {
  FlatList,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  View,
  useWindowDimensions
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Planet } from '@/src/components/Planet'
import { IconButton } from '@/src/components/IconButton'
import { SlideView } from '@/src/onboarding/SlideView'
import { markOnboardingCompleted } from '@/src/onboarding/onboardingStorage'
import { requestNotificationPermission } from '@/src/lifecycle/notificationPermission'
import logoOnLight from '../../../assets/bitdrop-logo-dark.png'
import logoOnDark from '../../../assets/bitdrop-logo.png'

const STEP_COUNT = onboardingStepKinds.length - 1

export default function OnboardingScreen() {
  const { t } = useTranslation(['common'])
  const { theme, themeType } = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [progress, setProgress] = useState(0)
  const listRef = useRef<FlatList<OnboardingStepKind>>(null)
  const index = Math.round(progress)
  const isWelcome = index === 0
  const isLast = index === onboardingStepKinds.length - 1
  const brandLogo = themeType === ThemeType.Light ? logoOnLight : logoOnDark

  const finish = () => {
    markOnboardingCompleted()
    router.replace('/send')
    requestNotificationPermission().catch((err: unknown) => {
      console.warn('onboarding: notification permission request failed', err)
    })
  }

  const goTo = (target: number) => {
    listRef.current?.scrollToIndex({ index: target, animated: true })
  }

  const next = () => {
    if (isLast) {
      finish()
      return
    }
    goTo(index + 1)
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setProgress(event.nativeEvent.contentOffset.x / width)
  }

  const renderItem = useCallback(
    ({ item }: { item: OnboardingStepKind }) => <SlideView kind={item} width={width} />,
    [width]
  )

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: theme.colors.colorBackground,
          paddingTop: insets.top + 8
        }
      ]}
    >
      <NightSky />
      <View style={styles.header}>
        {isWelcome ? (
          <Image source={brandLogo} style={styles.brandLogo} resizeMode='contain' />
        ) : (
          <>
            <IconButton
              icon='back'
              label={t('common:actions.back')}
              onPress={() => goTo(index - 1)}
            />
            <View style={styles.progress}>
              <SegmentedProgress
                count={STEP_COUNT}
                activeIndex={index - 1}
                progress={Math.max(0, progress - 1)}
              />
            </View>
          </>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={onboardingStepKinds}
        keyExtractor={(item) => item}
        renderItem={renderItem}
        extraData={index}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        style={styles.pager}
      />

      <Planet pose={isWelcome ? 'wave' : 'parcel'} dome={150} inset={insets.bottom}>
        <Button onClick={next} size='lg' variant='light'>
          {isWelcome ? t('common:actions.getStarted') : t('common:actions.continue')}
        </Button>
      </Planet>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1
  },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20
  },
  brandLogo: {
    flex: 1,
    height: 32
  },
  progress: {
    width: '32%'
  },
  pager: {
    flex: 1
  }
})
