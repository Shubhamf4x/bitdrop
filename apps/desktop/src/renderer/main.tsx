import React from 'react'
import ReactDOM from 'react-dom/client'
import {
  CrashScreen,
  ErrorBoundary,
  ThemeProvider,
  applyDocumentTheme,
  getSystemTheme,
  resolveThemePreference,
  setReduceMotion,
  type ThemePreference
} from '@bitdrop/components'
import {
  initI18n,
  isSupportedLocaleCode,
  resolveLocalePreference,
  useTranslation
} from '@bitdrop/locales'
import {
  bindTransferApi,
  startBackgroundReconnectEffect,
  startDownloadRetryEffect,
  startPeerWatchdog
} from '@bitdrop/domain'
import App from './App.js'
import { bridgeApi, hasBridge } from './api/bridgeApi'
import { startDeepLinkHandler } from './lifecycle/deepLinkHandler'
import { getCustomRelay, getCustomRelayFallback, isRelayEnabled } from './lifecycle/relayStorage'
import { getSavedLocalePreference } from './lifecycle/localePreferenceStorage'
import { getSavedThemePreference, setSavedThemePreference } from './lifecycle/themeStorage'
import { isReduceMotionSaved } from './lifecycle/motionStorage'
import { getDesktopSystemLocales } from './lifecycle/systemLocale'
import { startUpdates } from './lifecycle/updates'
import './strict.css'
import './fonts.css'
import './index.css'

function DesktopCrashScreen({ error }: { error: Error }) {
  const { t } = useTranslation(['errors'])

  return (
    <CrashScreen
      error={error}
      onRestart={() => bridgeApi.appRestart?.()}
      title={t('errors:crash.title')}
      description={t('errors:crash.desktopDescription')}
      restartLabel={t('errors:crash.restartApp')}
    />
  )
}

const savedThemePreference = getSavedThemePreference()

function handleThemePreferenceChange(preference: ThemePreference) {
  setSavedThemePreference(preference)
  if (!hasBridge()) return
  bridgeApi
    .setThemePreference(preference)
    .catch((error) => console.error('setThemePreference', error))
}

function DesktopRoot() {
  const { i18n, t, ready } = useTranslation(['settings', 'common'])
  const language = i18n.resolvedLanguage ?? i18n.language
  const locale = isSupportedLocaleCode(language) ? language : 'en-US'

  React.useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  React.useEffect(() => {
    if (!hasBridge() || !ready) return
    bridgeApi
      .setSystemTrayLabels({
        open: t('settings:systemTray.open'),
        quit: t('settings:systemTray.quit'),
        tooltip: t('common:app.name')
      })
      .catch((error) => console.error('setSystemTrayLabels', error))
  }, [locale, t, ready])

  return (
    <ThemeProvider
      preference={savedThemePreference}
      onPreferenceChange={handleThemePreferenceChange}
    >
      <ErrorBoundary fallback={(error) => <DesktopCrashScreen error={error} />}>
        <App />
      </ErrorBoundary>
    </ThemeProvider>
  )
}

setReduceMotion(isReduceMotionSaved())
applyDocumentTheme(resolveThemePreference(savedThemePreference, getSystemTheme()))

if (hasBridge()) {
  bindTransferApi(bridgeApi, {
    onError: (context, error) => console.error(context, error)
  })
  bridgeApi.worker
    .setRelayConfig({
      enabled: isRelayEnabled(),
      customRelay: getCustomRelay(),
      customRelayFallback: getCustomRelayFallback()
    })
    .catch((err) => console.error('setRelayConfig', err))
  startPeerWatchdog()
  startDownloadRetryEffect()
  startBackgroundReconnectEffect()
  startDeepLinkHandler()
  startUpdates()
}

async function bootstrap() {
  try {
    await initI18n(resolveLocalePreference(getSavedLocalePreference(), getDesktopSystemLocales()))
  } catch (error) {
    console.error('Failed to bootstrap locale', error)
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <DesktopRoot />
    </React.StrictMode>
  )
}

void bootstrap()
