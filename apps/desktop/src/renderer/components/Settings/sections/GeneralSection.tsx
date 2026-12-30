import { useEffect, useRef, useState } from 'react'
import {
  AppearancePicker,
  Button,
  LinkCard,
  LinkRow,
  setReduceMotion,
  SYSTEM_THEME_PREFERENCE,
  ThemeType,
  ToggleSwitch,
  useTheme
} from '@bitdrop/components'
import { FolderIcon } from '@bitdrop/components/icons'
import { useAutoAcceptSetting } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { bridgeApi } from '../../../api/bridgeApi'
import { autoAcceptStoragePort } from '../../../lifecycle/autoAcceptStorage'
import { useToast } from '../../Toast'
import { isAskEveryTime, setAskEveryTime } from '../../../lifecycle/downloadLocationStorage'
import { isReduceMotionSaved, saveReduceMotion } from '../../../lifecycle/motionStorage'
import { SectionShell } from './SectionShell'

const MAX_PATH_CHARS = 52

function truncatePath(folder: string): string {
  if (folder.length <= MAX_PATH_CHARS) return folder
  const tail = folder.slice(-(MAX_PATH_CHARS - 1))
  const cut = tail.indexOf('/')
  return `…${cut > 0 ? tail.slice(cut) : tail}`
}

export function GeneralSection() {
  const { t } = useTranslation(['settings', 'errors', 'common'])
  const { theme, themePreference, setThemePreference } = useTheme()
  const c = theme.colors
  const toast = useToast()

  const appearanceLabels = {
    [ThemeType.Light]: t('settings:appearance.light'),
    [ThemeType.Dark]: t('settings:appearance.dark'),
    [SYSTEM_THEME_PREFERENCE]: t('settings:appearance.system')
  }

  const [folder, setFolder] = useState<string | null>(null)
  const [askEveryTime, setAsk] = useState(isAskEveryTime)
  const [reduceMotion, setReduceMotionState] = useState(isReduceMotionSaved)
  const [systemTrayEnabled, setSystemTrayEnabled] = useState(false)
  const [systemTrayBusy, setSystemTrayBusy] = useState(true)
  const systemTrayChanging = useRef(false)
  const supportsSystemTray = bridgeApi.platform() !== 'darwin'
  const autoAccept = useAutoAcceptSetting(autoAcceptStoragePort)
  const [shareExtension, setShareExtension] = useState<ShareExtensionState>('unknown')
  const awaitingSettingsVisit = useRef(false)

  useEffect(() => {
    bridgeApi
      .getDownloadFolder()
      .then(setFolder)
      .catch((error) => console.error('GeneralSection: could not load download folder', error))
  }, [])

  useEffect(() => {
    let current = true
    bridgeApi
      .getSystemTrayEnabled()
      .then((enabled) => {
        if (current) setSystemTrayEnabled(enabled)
      })
      .catch((error) => console.error('GeneralSection: could not load tray setting', error))
      .finally(() => {
        if (current) setSystemTrayBusy(false)
      })
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    if (bridgeApi.platform() !== 'darwin') return

    const check = () => {
      bridgeApi
        .shareExtensionState()
        .then(setShareExtension)
        .catch((error) => console.error('GeneralSection: could not read share menu state', error))
    }

    const recheckAfterSettingsVisit = () => {
      if (!awaitingSettingsVisit.current) return
      awaitingSettingsVisit.current = false
      check()
    }

    check()
    window.addEventListener('focus', recheckAfterSettingsVisit)
    return () => window.removeEventListener('focus', recheckAfterSettingsVisit)
  }, [])

  const handleChangeFolder = async () => {
    try {
      const picked = await bridgeApi.chooseDownloadFolder()
      if (picked) setFolder(picked)
    } catch (error) {
      console.error('GeneralSection: could not save download folder', error)
      toast.show({ title: t('settings:downloads.changeFailed'), variant: 'error' })
    }
  }

  const handleAutoSaveToggle = (next: boolean) => {
    setAsk(!next)
    setAskEveryTime(!next)
  }

  const handleShareMenuToggle = () => {
    awaitingSettingsVisit.current = true
    bridgeApi
      .openShareSettings()
      .catch((error) => console.error('GeneralSection: could not open share settings', error))
  }

  const handleSystemTrayToggle = async (next: boolean) => {
    if (systemTrayChanging.current) return
    systemTrayChanging.current = true
    setSystemTrayBusy(true)
    const previous = systemTrayEnabled
    setSystemTrayEnabled(next)
    try {
      setSystemTrayEnabled(await bridgeApi.setSystemTrayEnabled(next))
    } catch (error) {
      setSystemTrayEnabled(previous)
      console.error('GeneralSection: could not change tray setting', error)
      toast.show({ title: t('settings:systemTray.changeFailed'), variant: 'error' })
    } finally {
      systemTrayChanging.current = false
      setSystemTrayBusy(false)
    }
  }

  const handleReduceMotionToggle = (next: boolean) => {
    setReduceMotionState(next)
    setReduceMotion(next)
    saveReduceMotion(next)
  }

  return (
    <SectionShell title={t('settings:sections.general')}>
      <div className='flex flex-col gap-2.5'>
        <LinkCard>
          <LinkRow
            compact
            isLast={askEveryTime}
            label={t('settings:downloads.autoSaveLabel')}
            trailing={
              <ToggleSwitch
                checked={!askEveryTime}
                onChange={handleAutoSaveToggle}
                aria-label={t('settings:downloads.autoSaveLabel')}
              />
            }
          />
          {askEveryTime ? null : (
            <LinkRow
              compact
              isLast
              icon={<FolderIcon size={16} color={c.colorTextMuted} />}
              label={folder ? truncatePath(folder) : t('settings:downloads.chooseFolder')}
              trailing={
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => handleChangeFolder().catch(console.error)}
                >
                  {t('settings:downloads.change')}
                </Button>
              }
            />
          )}
        </LinkCard>

        <LinkCard>
          <LinkRow
            compact
            label={t('settings:pairing.autoAccept.label')}
            subtitle={t('settings:pairing.autoAccept.description')}
            trailing={
              <ToggleSwitch
                checked={autoAccept.enabled}
                onChange={autoAccept.setEnabled}
                aria-label={t('settings:pairing.autoAccept.label')}
              />
            }
          />

          {shareExtension !== 'unknown' && (
            <LinkRow
              compact
              label={t('settings:shareMenu.label')}
              subtitle={t('settings:shareMenu.description')}
              trailing={
                <ToggleSwitch
                  checked={shareExtension === 'enabled'}
                  onChange={handleShareMenuToggle}
                  aria-label={t('settings:shareMenu.label')}
                />
              }
            />
          )}

          {supportsSystemTray && (
            <LinkRow
              compact
              label={t('settings:systemTray.label')}
              subtitle={t('settings:systemTray.description')}
              trailing={
                <ToggleSwitch
                  checked={systemTrayEnabled}
                  disabled={systemTrayBusy}
                  onChange={handleSystemTrayToggle}
                  aria-label={t('settings:systemTray.label')}
                />
              }
            />
          )}

          <LinkRow
            compact
            isLast
            label={t('settings:reduceMotion.label')}
            subtitle={t('settings:reduceMotion.description')}
            trailing={
              <ToggleSwitch
                checked={reduceMotion}
                onChange={handleReduceMotionToggle}
                aria-label={t('settings:reduceMotion.label')}
              />
            }
          />
        </LinkCard>

        <div className='mt-3 flex flex-col gap-2.5'>
          <h3 className='m-0 text-[16px] font-semibold text-text-primary'>
            {t('settings:appearance.title')}
          </h3>
          <AppearancePicker
            value={themePreference}
            labels={appearanceLabels}
            onChange={setThemePreference}
          />
        </div>
      </div>
    </SectionShell>
  )
}
