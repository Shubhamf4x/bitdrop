import { useState } from 'react'
import { View, StyleSheet } from 'react-native'
import { Text } from '@/src/components/ThemedText'
import {
  addSelectedFiles,
  canAddTextSnippet,
  createTextSnippet,
  formatTextSnippetPreview,
  removeSelectedFile,
  useTransferStore,
  type SendComposeMode
} from '@bitdrop/domain'
import {
  ErrorBanner,
  LinkRow,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  Button,
  useTheme
} from '@bitdrop/components'
import { MessageSquareIcon, PlusIcon } from '@bitdrop/components/icons'
import { useTranslation } from '@bitdrop/locales'

interface SelectFilesViewProps {
  mode: SendComposeMode
  onModeChange: (mode: SendComposeMode) => void
  onBrowse: () => void
  error: string | null
}

export function SelectFilesView({ mode, onModeChange, onBrowse, error }: SelectFilesViewProps) {
  const { t } = useTranslation(['send', 'common'])
  const { theme } = useTheme()
  const c = theme.colors
  const selectedFiles = useTransferStore((s) => s.selectedFiles)
  const [textInput, setTextInput] = useState('')

  const hasSelectedFiles = selectedFiles.length > 0
  const trimmedText = textInput.trim()
  const fileItems = selectedFiles.filter((file) => file.kind !== 'text')
  const textItems = selectedFiles.filter((file) => file.kind === 'text')

  const addTextItem = () => {
    if (!canAddTextSnippet(textInput)) return
    addSelectedFiles([createTextSnippet(textInput)])
    setTextInput('')
  }

  return (
    <View style={styles.container}>
      <View>
        <Tabs
          stretch
          value={mode}
          onValueChange={(value) => onModeChange(value as SendComposeMode)}
        >
          <TabsList>
            <TabsTrigger value='files'>{t('common:files.files')}</TabsTrigger>
            <TabsTrigger value='text'>{t('common:files.text')}</TabsTrigger>
          </TabsList>
        </Tabs>
      </View>

      {mode === 'text' ? (
        <Textarea
          placeholder={t('send:actions.typeSnippet')}
          height={hasSelectedFiles ? 141 : 198}
          value={textInput}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setTextInput(e.target.value)}
          footer={
            <>
              {trimmedText.length > 0 ? (
                <Text style={[styles.charCount, { color: c.colorTextFaint }]}>
                  {t('common:units.chars', { count: textInput.length })}
                </Text>
              ) : (
                <View />
              )}
              <Button
                disabled={!canAddTextSnippet(textInput)}
                onClick={addTextItem}
                size='sm'
                variant='primary'
              >
                {t('common:actions.add')}
              </Button>
            </>
          }
        />
      ) : hasSelectedFiles ? (
        <Button
          onClick={onBrowse}
          size='lg'
          variant='secondary'
          width='full'
          icon={<PlusIcon size={18} />}
        >
          {t('send:actions.addMoreFiles')}
        </Button>
      ) : null}

      {fileItems.length > 0 && (
        <View style={styles.fileList}>
          <Text style={[styles.listHeading, { color: c.colorTextMuted }]}>
            {t('send:files.addedFiles')}
          </Text>
          {fileItems.map((file) => (
            <LinkRow
              key={file.path}
              file
              standalone
              label={file.name}
              onRemove={() => removeSelectedFile(file.path)}
              removeLabel={t('send:files.removeLabel', { name: file.name })}
              size={file.size}
            />
          ))}
        </View>
      )}

      {textItems.length > 0 && (
        <View style={styles.fileList}>
          <Text style={[styles.listHeading, { color: c.colorTextMuted }]}>
            {t('send:files.addedText')}
          </Text>
          {textItems.map((file) => {
            const preview = formatTextSnippetPreview(file.content ?? file.name)
            const chars = (file.content ?? '').length
            return (
              <LinkRow
                key={file.path}
                icon={<MessageSquareIcon size={17} color={c.colorInfo} />}
                iconBackground={c.colorInfoSubtle}
                standalone
                label={preview}
                subtitle={`${t('common:files.text')} · ${t('common:units.chars', { count: chars })}`}
                subtitleTone='faint'
                onRemove={() => removeSelectedFile(file.path)}
                removeLabel={t('send:files.removeLabel', { name: preview })}
              />
            )
          })}
        </View>
      )}

      <ErrorBanner message={error} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    gap: 16
  },
  fileList: {
    gap: 8
  },
  listHeading: {
    fontSize: 13,
    fontWeight: '500'
  },
  charCount: {
    fontSize: 13
  }
})
