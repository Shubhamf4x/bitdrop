import {
  APP_FONT_FAMILY,
  CrashScreen,
  ErrorBoundary,
  setReduceMotion,
  ThemeProvider,
  ThemeType,
  useTheme
} from '@bitdrop/components'
import type { Theme, ThemePreference } from '@bitdrop/components'
import {
  bindTransferApi,
  PLUS_NAME,
  startBackgroundReconnectEffect,
  startDownloadRetryEffect,
  startPeerWatchdog,
  useUpdateStore,
  useWhatsNew
} from '@bitdrop/domain'
import { initI18n, resolveLocalePreference, useTranslation } from '@bitdrop/locales'
import Constants from 'expo-constants'
import { Stack } from 'expo-router'
import { Platform, StyleSheet, View } from 'react-native'
import { useEffect, useState } from 'react'
import * as SplashScreen from 'expo-splash-screen'
import * as SystemUI from 'expo-system-ui'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { mobileApi } from '../src/api/mobileApi'
import { ToastProvider } from '../src/components/Toast'
import { PairRequestBanner } from '../src/components/PairRequestBanner'
import { InviteBanner } from '../src/components/InviteBanner'
import { JoinOfferDialog } from '../src/components/JoinOfferDialog'
import { useAppFonts } from '../src/theme/useAppFonts'
import { startAppStateBridge } from '../src/lifecycle/appStateBridge'
import { startBackgroundTransferService } from '../src/lifecycle/backgroundTransferService'
import { startDeepLinkHandler } from '../src/lifecycle/deepLinkHandler'
import { DeepLinkGate } from '../src/lifecycle/DeepLinkGate'
import { getSavedLocalePreference } from '../src/lifecycle/localePreferenceStorage'
import {
  getSavedThemePreference,
  getThemePreferenceSnapshot,
  setSavedThemePreference
} from '../src/lifecycle/themePreferenceStorage'
import { isRelayEnabled } from '../src/lifecycle/relayStorage'
import { startMobilePlus, usePalette } from '../src/lifecycle/plus'
import { startUpdates } from '../src/lifecycle/updates'
import { whatsNewStorage } from '../src/lifecycle/whatsNewStorage'
import { isOnboardingCompleted } from '../src/onboarding/onboardingStorage'
import { UpdateSheet, WhatsNewModal } from '@/src/components'
import { getMobileSystemLocales } from '../src/lifecycle/systemLocale'
import { ShareIntentHandler } from '../src/lifecycle/ShareIntentHandler'
import { startDownloadRoutingEffect, startGroupFileRouting } from '../src/transfer/receive'
import { isReduceMotionSaved } from '../src/lifecycle/motionStorage'

SplashScreen.preventAutoHideAsync().catch(() => {})

bindTransferApi(mobileApi, {
  onError: (context, error) => console.error(context, error)
})
mobileApi.worker
  .setRelayConfig({ enabled: isRelayEnabled() })
  .catch((err) => console.error('setRelayConfig', err))
startAppStateBridge()
startPeerWatchdog()
startBackgroundReconnectEffect()
startDownloadRetryEffect()
startBackgroundTransferService()
startDownloadRoutingEffect()
startGroupFileRouting()
setReduceMotion(isReduceMotionSaved())
startDeepLinkHandler()
startUpdates()
startMobilePlus()

function MobileCrashScreen({ error, onRestart }: { error: Error; onRestart: () => void }) {
  const { t } = useTranslation(['errors'])

  return (
    <CrashScreen
      error={error}
      onRestart={onRestart}
      title={t('errors:crash.title')}
      description={t('errors:crash.mobileDescription')}
      restartLabel={t('errors:crash.tryAgain')}
    />
  )
}

function getHeaderOptions(theme: Theme) {
  return {
    headerShown: true,
    headerStyle: { backgroundColor: theme.colors.colorBackground },
    headerTintColor: theme.colors.colorTextPrimary,
    headerShadowVisible: false,
    headerTitleAlign: 'center',
    ...(Platform.OS === 'ios' ? { headerBackButtonDisplayMode: 'minimal' as const } : {})
  } as const
}

function getFlowScreenOptions(theme: Theme) {
  return {
    ...getHeaderOptions(theme),
    headerTitle: '',
    headerBackButtonMenuEnabled: false
  } as const
}

function getTitledScreenOptions(theme: Theme) {
  return {
    ...getHeaderOptions(theme),
    headerTitleStyle: { fontFamily: APP_FONT_FAMILY }
  } as const
}

function persistThemePreference(preference: ThemePreference) {
  setSavedThemePreference(preference).catch((error) =>
    console.error('setSavedThemePreference', error)
  )
}

function ThemedStack() {
  const { theme, themeType } = useTheme()
  const { t } = useTranslation(['settings', 'receive', 'groups'])
  const flowScreenOptions = getFlowScreenOptions(theme)
  const titledScreenOptions = getTitledScreenOptions(theme)
  const statusBarStyle = themeType === ThemeType.Light ? 'dark' : 'light'

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.colorBackground).catch((error) =>
      console.error('setSystemBackgroundColor', error)
    )
  }, [theme])

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: theme.colors.colorBackground },
        statusBarStyle
      }}
    >
      <Stack.Screen name='index' options={{ headerShown: false }} />
      <Stack.Screen name='(tabs)' options={{ headerShown: false }} />
      <Stack.Screen name='onboarding' options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen
        name='settings'
        options={{ ...titledScreenOptions, title: t('settings:title') }}
      />
      <Stack.Screen
        name='language'
        options={{ ...titledScreenOptions, title: t('settings:languageTitle') }}
      />
      <Stack.Screen
        name='general'
        options={{ ...titledScreenOptions, title: t('settings:sections.general') }}
      />
      <Stack.Screen
        name='connection'
        options={{ ...titledScreenOptions, title: t('settings:rows.connection') }}
      />
      <Stack.Screen
        name='devices'
        options={{ ...titledScreenOptions, title: t('settings:pairing.pairedDevices') }}
      />
      <Stack.Screen
        name='about'
        options={{ ...titledScreenOptions, title: t('settings:sections.about') }}
      />
      <Stack.Screen name='plus' options={{ ...titledScreenOptions, title: PLUS_NAME }} />
      <Stack.Screen name='groups/detail' options={titledScreenOptions} />
      <Stack.Screen name='groups/entry' options={titledScreenOptions} />
      <Stack.Screen
        name='groups/rename'
        options={{ ...titledScreenOptions, title: t('groups:rename') }}
      />
      <Stack.Screen name='send/share' options={flowScreenOptions} />
      <Stack.Screen name='receive/scan' options={flowScreenOptions} />
      <Stack.Screen
        name='receive/connecting'
        options={{ ...titledScreenOptions, title: t('receive:page.tabTitle') }}
      />
      <Stack.Screen name='receive/incoming' options={flowScreenOptions} />
      <Stack.Screen
        name='receive/complete'
        options={{
          headerShown: false,
          gestureEnabled: false
        }}
      />
    </Stack>
  )
}

function AppShell() {
  const palette = usePalette()
  const updatePromptOpen = useUpdateStore((s) => s.prompt !== 'closed')
  const whatsNew = useWhatsNew({
    version: Constants.expoConfig?.version ?? '',
    storage: whatsNewStorage,
    isReturningUser: isOnboardingCompleted
  })

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <ThemeProvider
          palette={palette}
          preference={getThemePreferenceSnapshot()}
          onPreferenceChange={persistThemePreference}
        >
          <ErrorBoundary
            fallback={(error, reset) => <MobileCrashScreen error={error} onRestart={reset} />}
          >
            <ToastProvider>
              <ShareIntentHandler />
              <ThemedStack />
              <DeepLinkGate />
              <UpdateSheet />
              <WhatsNewModal
                open={whatsNew.release !== null && !updatePromptOpen}
                release={whatsNew.release}
                onClose={whatsNew.dismiss}
              />
              <PairRequestBanner />
              <InviteBanner />
              <JoinOfferDialog />
            </ToastProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </View>
    </SafeAreaProvider>
  )
}

export default function RootLayout() {
  const [preferencesReady, setPreferencesReady] = useState(false)
  const [fontsLoaded, fontError] = useAppFonts()

  useEffect(() => {
    let mounted = true
    async function initializePreferences() {
      try {
        const [locale] = await Promise.all([getSavedLocalePreference(), getSavedThemePreference()])
        await initI18n(resolveLocalePreference(locale, getMobileSystemLocales()))
      } catch (error) {
        console.error('Failed to initialize preferences:', error)
      } finally {
        if (mounted) setPreferencesReady(true)
      }
    }

    void initializePreferences()
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (preferencesReady && fontsLoaded) {
      SplashScreen.hideAsync().catch(console.warn)
    }
  }, [fontsLoaded, preferencesReady])

  if (fontError) throw fontError
  if (!preferencesReady || !fontsLoaded) return null

  return <AppShell />
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  }
})
