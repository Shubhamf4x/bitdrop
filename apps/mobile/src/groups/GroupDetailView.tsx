import { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Linking, StyleSheet, View } from 'react-native'
import { Paths } from 'expo-file-system'
import { Stack, useRouter } from 'expo-router'
import { Button, ErrorBanner, useTheme } from '@bitdrop/components'
import { DownloadIcon, MoreHorizontalIcon, PlusIcon, UsersIcon } from '@bitdrop/components/icons'
import {
  blockGroupMember,
  cancelGroupDownload,
  downloadGroupFile,
  getDownloadableFiles,
  getGroupName,
  getGroupSummary,
  getSharePercent,
  markGroupSeen,
  shareToGroup,
  useGroupConfirmation,
  useGroupStore,
  useStableCallback,
  type GroupFileAction,
  type GroupFileView,
  type GroupView,
  type SelectedFile
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { uriToPath } from '@/src/api/mobileApi'
import { ConfirmDialog, Layout } from '@/src/components'
import { Text } from '@/src/components/ThemedText'
import { useToast } from '@/src/components/Toast'
import { lightTap } from '@/src/haptics'
import { SHEET_TRANSITION_MS } from '@/src/pairing/useDeviceRename'
import { openSavedFile } from '@/src/transfer/receive'
import { useFilePicker } from '@/src/transfer/send'
import { GroupActionsSheet } from './GroupActionsSheet'
import { GroupFileItem } from './GroupFileItem'
import { GroupInviteSheet } from './GroupInviteSheet'
import { GroupPeopleSheet } from './GroupPeopleSheet'

const fileKey = (file: GroupFileView) => file.id

const RowGap = () => <View style={styles.gap} />

type Sheet = 'actions' | 'invite' | 'people'

export function GroupDetailView({ group }: { group: GroupView }) {
  const { t } = useTranslation(['groups', 'common', 'send'])
  const { theme } = useTheme()
  const c = theme.colors
  const router = useRouter()
  const toast = useToast()
  const sharing = useGroupStore((s) => s.sharing[group.id])
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const active = group.status === 'active'
  const downloadable = active
    ? getDownloadableFiles(group).filter(({ sources }) => sources > 0)
    : []

  useEffect(() => {
    if (group.unread > 0) void markGroupSeen(group.id)
  }, [group.id, group.unread])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const closeSheet = () => setSheet(null)

  const afterSheet = (next: () => void) => {
    setSheet(null)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(next, SHEET_TRANSITION_MS)
  }

  const settle = async (task: Promise<boolean>) => {
    if (!(await task)) toast.show({ title: t('groups:actionFailed'), tone: 'error' })
  }

  const confirmation = useGroupConfirmation(
    t,
    group,
    (task) => void settle(task),
    (url) => Linking.openURL(url)
  )

  const share = async (files: SelectedFile[]) => {
    const { failed } = await shareToGroup(
      group.id,
      files.map(({ path, name, isTemporary }) => ({ path, name, isTemporary }))
    )
    if (failed.length > 0) {
      toast.show({ title: t('groups:addFailed', { count: failed.length }), tone: 'error' })
    }
  }

  const { browse, error: pickError } = useFilePicker((files) => {
    share(files).catch((error) => console.error('GroupDetailView: share failed', error))
  })

  const download = async (files: GroupFileView[]) => {
    const targetDir = uriToPath(Paths.document.uri)
    const results = await Promise.all(
      files.map((file) => downloadGroupFile(group.id, file.id, targetDir))
    )
    if (results.includes(false)) toast.show({ title: t('groups:actionFailed'), tone: 'error' })
  }

  const act = (action: GroupFileAction, file: GroupFileView) => {
    lightTap()
    if (action === 'open') {
      if (file.openPath) openSavedFile(file.openPath, file.name)
    } else if (action === 'cancel') {
      void settle(cancelGroupDownload(group.id, file.id))
    } else {
      void download([file])
    }
  }

  const onFileAction = useStableCallback(act)
  const onFileRemove = useStableCallback((file: GroupFileView) =>
    confirmation.ask({ kind: 'file', file })
  )
  const onFileReport = useStableCallback((file: GroupFileView) =>
    confirmation.ask({ kind: 'report', report: { file } })
  )
  const { status, isOwner } = group
  const renderFile = useCallback(
    ({ item }: { item: GroupFileView }) => (
      <GroupFileItem
        groupStatus={status}
        isOwner={isOwner}
        file={item}
        onAction={onFileAction}
        onRemove={onFileRemove}
        onReport={onFileReport}
      />
    ),
    [status, isOwner, onFileAction, onFileRemove, onFileReport]
  )

  return (
    <>
      <Stack.Screen
        options={{
          title: getGroupName(t, group),
          headerRight: () => (
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('groups:options')}
              icon={<MoreHorizontalIcon size={20} />}
              onClick={() => setSheet('actions')}
            />
          )
        }}
      />
      <Layout
        hasNativeHeader
        noScroll
        footer={
          active ? (
            <>
              <Text style={[styles.hint, { color: c.colorTextMuted }]}>{t('groups:keepOpen')}</Text>
              <Button
                size='lg'
                variant='primary'
                width='full'
                loading={Boolean(sharing)}
                disabled={Boolean(sharing)}
                icon={<PlusIcon size={18} />}
                onClick={browse}
              >
                {sharing
                  ? t('groups:adding', { percent: getSharePercent(sharing) })
                  : t('send:actions.addFiles')}
              </Button>
            </>
          ) : undefined
        }
      >
        <FlatList
          data={group.files}
          keyExtractor={fileKey}
          renderItem={renderFile}
          ListHeaderComponent={
            <View style={styles.top}>
              <Text style={[styles.summary, { color: c.colorTextSecondary }]}>
                {getGroupSummary(t, group)}
              </Text>
              {active ? (
                <View style={styles.buttons}>
                  <Button
                    size='sm'
                    variant='secondary'
                    icon={<UsersIcon size={15} />}
                    onClick={() => setSheet('invite')}
                  >
                    {t('groups:invite')}
                  </Button>
                  {downloadable.length > 1 ? (
                    <Button
                      size='sm'
                      variant='secondary'
                      icon={<DownloadIcon size={15} />}
                      onClick={() => {
                        lightTap()
                        void download(downloadable)
                      }}
                    >
                      {t('common:actions.downloadAll')}
                    </Button>
                  ) : null}
                </View>
              ) : (
                <ErrorBanner
                  message={t(
                    group.status === 'removed'
                      ? 'groups:ended.removedMessage'
                      : 'groups:ended.expiredMessage'
                  )}
                />
              )}
              <ErrorBanner message={pickError} />
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: c.colorTextPrimary }]}>
                {t('groups:empty')}
              </Text>
              {active ? (
                <Text style={[styles.emptyHint, { color: c.colorTextMuted }]}>
                  {t('groups:emptyHint')}
                </Text>
              ) : null}
            </View>
          }
          ItemSeparatorComponent={RowGap}
          contentContainerStyle={styles.content}
          initialNumToRender={12}
          windowSize={9}
          style={styles.list}
        />
      </Layout>

      <GroupActionsSheet
        open={sheet === 'actions'}
        onClose={closeSheet}
        onPeople={() => afterSheet(() => setSheet('people'))}
        onRename={
          group.isOwner && active
            ? () => afterSheet(() => router.push('/groups/rename'))
            : undefined
        }
        onLeave={() => afterSheet(() => confirmation.ask({ kind: 'leave' }))}
      />
      <GroupInviteSheet
        open={sheet === 'invite' && active}
        group={group}
        onClose={closeSheet}
        onReplaceLink={() => afterSheet(() => confirmation.ask({ kind: 'link' }))}
      />
      <GroupPeopleSheet
        open={sheet === 'people'}
        group={group}
        onClose={closeSheet}
        onRemove={(member) => afterSheet(() => confirmation.ask({ kind: 'member', member }))}
        onBlock={(member) => {
          if (member.isBlocked) void settle(blockGroupMember(group.id, member.key, false))
          else afterSheet(() => confirmation.ask({ kind: 'block', member }))
        }}
        onReport={(member) =>
          afterSheet(() => confirmation.ask({ kind: 'report', report: { member } }))
        }
      />
      <ConfirmDialog {...confirmation.dialog} />
    </>
  )
}

const styles = StyleSheet.create({
  top: { gap: 14, marginBottom: 18 },
  summary: { fontSize: 14, textAlign: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  list: { flex: 1 },
  content: { flexGrow: 1, paddingBottom: 8 },
  gap: { height: 8 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyHint: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  hint: { fontSize: 13, lineHeight: 19, textAlign: 'center' }
})
