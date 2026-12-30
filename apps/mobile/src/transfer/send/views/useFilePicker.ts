import { useState } from 'react'
import { ActionSheetIOS, Alert, Platform } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import { addSelectedFiles, fileUriToPath, type SelectedFile } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'

export function useFilePicker(onPick: (files: SelectedFile[]) => void = addSelectedFiles) {
  const { t } = useTranslation(['send', 'common'])
  const [error, setError] = useState<string | null>(null)

  const add = (files: SelectedFile[]) => {
    if (files.length === 0) return
    setError(null)
    onPick(files)
  }

  const pickFromFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        multiple: true,
        type: '*/*',
        copyToCacheDirectory: true
      })
      if (result.canceled) return
      add(
        result.assets.map((asset) => ({
          name: asset.name,
          path: fileUriToPath(asset.uri),
          size: asset.size,
          isTemporary: true
        }))
      )
    } catch (err) {
      setError(t('send:errors.failedPickFiles'))
      console.error(err)
    }
  }

  const pickFromPhotos = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 1,
        exif: false
      })
      if (result.canceled) return
      add(
        result.assets.map((asset) => ({
          name: asset.fileName ?? asset.uri.split('/').pop() ?? 'photo',
          path: fileUriToPath(asset.uri),
          size: asset.fileSize,
          isTemporary: true
        }))
      )
    } catch (err) {
      setError(t('send:errors.failedPickPhotos'))
      console.error(err)
    }
  }

  const browse = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [t('common:actions.cancel'), t('common:files.photos'), t('common:files.files')],
          cancelButtonIndex: 0
        },
        (index) => {
          if (index === 1) void pickFromPhotos()
          else if (index === 2) void pickFromFiles()
        }
      )
      return
    }

    Alert.alert(t('send:actions.pickFilesTitle'), undefined, [
      { text: t('common:actions.cancel'), style: 'cancel' },
      { text: t('common:files.photos'), onPress: () => void pickFromPhotos() },
      { text: t('common:files.files'), onPress: () => void pickFromFiles() }
    ])
  }

  return { browse, error }
}
