import { StyleSheet, View } from 'react-native'
import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { setReduceMotion, ToggleSwitch, useTheme } from '@bitdrop/components'
import { useAutoAcceptSetting } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Layout } from '@/src/components'
import { autoAcceptStoragePort } from '@/src/lifecycle/autoAcceptStorage'
import {
  MEDIA_DESTINATION_KEYS,
  isSaveMediaToPhotos,
  setSaveMediaToPhotos
} from '@/src/lifecycle/downloadPreferenceStorage'
import { isReduceMotionSaved, saveReduceMotion } from '@/src/lifecycle/motionStorage'

export default function GeneralScreen() {
  const { t } = useTranslation(['settings'])
  const { theme } = useTheme()
  const c = theme.colors
  const [mediaToPhotos, setMediaToPhotos] = useState(isSaveMediaToPhotos)
  const [reduceMotion, setReduceMotionState] = useState(isReduceMotionSaved)
  const autoAccept = useAutoAcceptSetting(autoAcceptStoragePort)

  useFocusEffect(
    useCallback(() => {
      setMediaToPhotos(isSaveMediaToPhotos())
    }, [])
  )

  const handleMediaToggle = (value: boolean) => {
    setMediaToPhotos(value)
    if (!setSaveMediaToPhotos(value)) setMediaToPhotos(!value)
  }

  const handleReduceMotionToggle = (value: boolean) => {
    setReduceMotionState(value)
    setReduceMotion(value)
    saveReduceMotion(value)
  }

  const cardStyle = {
    backgroundColor: c.colorBackgroundSubtle,
    borderColor: c.colorBorderPrimary
  }

  return (
    <Layout hasNativeHeader>
      <View style={[styles.card, cardStyle]}>
        <View style={styles.row}>
          <ToggleSwitch
            checked={mediaToPhotos}
            onChange={handleMediaToggle}
            label={t(MEDIA_DESTINATION_KEYS.label)}
            description={t(MEDIA_DESTINATION_KEYS.description)}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: c.colorBorderPrimary }]} />
        <View style={styles.row}>
          <ToggleSwitch
            checked={autoAccept.enabled}
            onChange={autoAccept.setEnabled}
            label={t('settings:pairing.autoAccept.label')}
            description={t('settings:pairing.autoAccept.description')}
          />
        </View>
        <View style={[styles.divider, { backgroundColor: c.colorBorderPrimary }]} />
        <View style={styles.row}>
          <ToggleSwitch
            checked={reduceMotion}
            onChange={handleReduceMotionToggle}
            label={t('settings:reduceMotion.label')}
            description={t('settings:reduceMotion.description')}
          />
        </View>
      </View>
    </Layout>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden'
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 13
  },
  divider: {
    height: 1,
    marginLeft: 16
  }
})
