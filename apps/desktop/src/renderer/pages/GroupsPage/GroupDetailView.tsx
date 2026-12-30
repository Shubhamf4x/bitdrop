import { useEffect, useState, type DragEvent } from 'react'
import { Button, ErrorBanner, ListItem } from '@bitdrop/components'
import {
  ArrowLeftIcon,
  DownloadIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  UsersIcon
} from '@bitdrop/components/icons'
import {
  blockGroupMember,
  cancelGroupDownload,
  downloadGroupFile,
  getDownloadableFiles,
  getGroupName,
  getGroupSummary,
  getSharePercent,
  loadGroups,
  markGroupSeen,
  normalizeSelectedFiles,
  renameGroup,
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
import { bridgeApi } from '../../api/bridgeApi'
import { AddFilesModal, ConfirmDialog, Popover, useToast } from '../../components'
import { isAskEveryTime } from '../../lifecycle/downloadLocationStorage'
import { collectDroppedFiles } from '../../lifecycle/droppedFiles'
import { GroupFileListRow } from './GroupFileListRow'
import { GroupInviteModal } from './GroupInviteModal'
import { GroupPeopleModal } from './GroupPeopleModal'
import { GroupRenameModal } from './GroupRenameModal'

type Dialog = 'add' | 'invite' | 'people' | 'rename'

interface GroupDetailViewProps {
  group: GroupView
  onBack: () => void
}

export function GroupDetailView({ group, onBack }: GroupDetailViewProps) {
  const { t } = useTranslation(['groups', 'common', 'send'])
  const toast = useToast()
  const sharing = useGroupStore((s) => s.sharing[group.id])
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dragging, setDragging] = useState(false)
  const active = group.status === 'active'
  const canAdd = active && !sharing
  const downloadable = active
    ? getDownloadableFiles(group).filter(({ sources }) => sources > 0)
    : []

  useEffect(() => {
    if (group.unread > 0) void markGroupSeen(group.id)
  }, [group.id, group.unread])

  const settle = async (task: Promise<boolean>) => {
    if (!(await task)) toast.show({ title: t('groups:actionFailed'), variant: 'error' })
  }

  const confirmation = useGroupConfirmation(
    t,
    group,
    (task) => void settle(task),
    (url) => bridgeApi.openExternalUrl(url)
  )

  const share = async (files: SelectedFile[]) => {
    if (files.length === 0) return
    const { failed } = await shareToGroup(
      group.id,
      files.map(({ path, name }) => ({ path, name }))
    )
    if (failed.length > 0) {
      toast.show({ title: t('groups:addFailed', { count: failed.length }), variant: 'error' })
    }
  }

  const pick = async (mode: PickMode) => {
    const picked = await bridgeApi.pickFiles(mode)
    if (picked) await share(normalizeSelectedFiles(picked, bridgeApi.getPathForFile))
  }

  const add = () => {
    if (bridgeApi.platform() === 'darwin') pick('combined').catch(console.error)
    else setDialog('add')
  }

  const download = async (files: GroupFileView[]) => {
    const folder = isAskEveryTime() ? null : await bridgeApi.getDownloadFolder()
    const targetDir = folder ?? (await bridgeApi.pickDirectory())
    if (!targetDir) return
    const results = await Promise.all(
      files.map((file) => downloadGroupFile(group.id, file.id, targetDir))
    )
    if (results.includes(false)) {
      toast.show({ title: t('groups:actionFailed'), variant: 'error' })
    }
  }

  const open = async (file: GroupFileView) => {
    if (!file.openPath) return
    const problem = await bridgeApi.openFile(file.openPath).catch((error) => String(error))
    if (!problem) return
    toast.show({ title: t('groups:actionFailed'), variant: 'error' })
    void loadGroups()
  }

  const act = (action: GroupFileAction, file: GroupFileView) => {
    if (action === 'open') void open(file)
    else if (action === 'cancel') void settle(cancelGroupDownload(group.id, file.id))
    else download([file]).catch(console.error)
  }

  const onFileAction = useStableCallback(act)
  const onFileRemove = useStableCallback((file: GroupFileView) =>
    confirmation.ask({ kind: 'file', file })
  )

  const onFileReport = useStableCallback((file: GroupFileView) =>
    confirmation.ask({ kind: 'report', report: { file } })
  )

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    if (canAdd) collectDroppedFiles(event.dataTransfer).then(share).catch(console.error)
  }

  return (
    <div
      className='flex h-full min-h-0 w-full flex-col'
      onDragOver={(event) => {
        event.preventDefault()
        if (canAdd) setDragging(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={onDrop}
    >
      <div className='flex shrink-0 items-center gap-3'>
        <Button
          variant='ghost'
          size='sm'
          iconOnly
          aria-label={t('common:actions.back')}
          icon={<ArrowLeftIcon size={18} />}
          onClick={onBack}
        />
        <div className='min-w-0 flex-1'>
          <h2 className='m-0 truncate text-[22px] font-semibold leading-[1.25] tracking-[-0.01em] text-text-primary'>
            {getGroupName(t, group)}
          </h2>
          <p className='m-0 mt-1 truncate text-[14px] text-text-secondary'>
            {getGroupSummary(t, group)}
          </p>
        </div>
        {active ? (
          <Button
            variant='secondary'
            size='sm'
            icon={<UsersIcon size={14} />}
            onClick={() => setDialog('invite')}
          >
            {t('groups:invite')}
          </Button>
        ) : null}
        <Popover
          trigger={
            <Button
              variant='ghost'
              size='sm'
              iconOnly
              aria-label={t('groups:options')}
              icon={<MoreHorizontalIcon size={16} />}
            />
          }
        >
          {(close) => (
            <>
              <ListItem
                variant='plain'
                icon={<UsersIcon size={16} />}
                label={t('groups:people')}
                onClick={() => {
                  close()
                  setDialog('people')
                }}
              />
              {group.isOwner && active ? (
                <ListItem
                  variant='plain'
                  icon={<PencilIcon size={16} />}
                  label={t('groups:rename')}
                  onClick={() => {
                    close()
                    setDialog('rename')
                  }}
                />
              ) : null}
              <ListItem
                tone='danger'
                icon={<LogOutIcon size={16} />}
                label={t('groups:leave')}
                onClick={() => {
                  close()
                  confirmation.ask({ kind: 'leave' })
                }}
              />
            </>
          )}
        </Popover>
      </div>

      {active ? null : (
        <div className='mt-4 shrink-0'>
          <ErrorBanner
            message={t(
              group.status === 'removed'
                ? 'groups:ended.removedMessage'
                : 'groups:ended.expiredMessage'
            )}
          />
        </div>
      )}

      <div
        className={`mt-6 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-2xl pr-1 ${
          dragging ? 'outline-2 outline-dashed outline-border-strong' : ''
        }`}
      >
        {group.files.length === 0 ? (
          <div className='m-auto max-w-[360px] text-center'>
            <p className='m-0 text-[18px] font-bold text-text-primary'>{t('groups:empty')}</p>
            {active ? (
              <p className='m-0 mt-2 text-[14px] leading-relaxed text-text-muted'>
                {t('groups:emptyHint')}
              </p>
            ) : null}
          </div>
        ) : (
          group.files.map((file) => (
            <GroupFileListRow
              key={file.id}
              groupStatus={group.status}
              isOwner={group.isOwner}
              file={file}
              onAction={onFileAction}
              onRemove={onFileRemove}
              onReport={onFileReport}
            />
          ))
        )}
      </div>

      {active ? (
        <div className='mt-4 flex shrink-0 items-center gap-4'>
          <p className='m-0 flex-1 text-[13px] leading-5 text-text-muted'>{t('groups:keepOpen')}</p>
          {downloadable.length > 1 ? (
            <Button
              variant='secondary'
              size='sm'
              icon={<DownloadIcon size={14} />}
              onClick={() => {
                download(downloadable).catch(console.error)
              }}
            >
              {t('common:actions.downloadAll')}
            </Button>
          ) : null}
          <Button
            variant='primary'
            size='sm'
            loading={Boolean(sharing)}
            disabled={!canAdd}
            icon={<PlusIcon size={14} />}
            onClick={add}
          >
            {sharing
              ? t('groups:adding', { percent: getSharePercent(sharing) })
              : t('send:actions.addFiles')}
          </Button>
        </div>
      ) : null}

      <AddFilesModal
        open={dialog === 'add'}
        onClose={() => setDialog(null)}
        onSelect={(mode) => {
          setDialog(null)
          pick(mode).catch(console.error)
        }}
      />
      <GroupInviteModal
        open={dialog === 'invite' && active}
        group={group}
        onClose={() => setDialog(null)}
        onReplaceLink={() => {
          setDialog(null)
          confirmation.ask({ kind: 'link' })
        }}
      />
      <GroupPeopleModal
        open={dialog === 'people'}
        group={group}
        onClose={() => setDialog(null)}
        onRemove={(member) => {
          setDialog(null)
          confirmation.ask({ kind: 'member', member })
        }}
        onBlock={(member) => {
          if (member.isBlocked) {
            void settle(blockGroupMember(group.id, member.key, false))
            return
          }
          setDialog(null)
          confirmation.ask({ kind: 'block', member })
        }}
        onReport={(member) => {
          setDialog(null)
          confirmation.ask({ kind: 'report', report: { member } })
        }}
      />
      <GroupRenameModal
        open={dialog === 'rename'}
        initialName={group.name}
        onClose={() => setDialog(null)}
        onRename={(name) => {
          setDialog(null)
          void settle(renameGroup(group.id, name))
        }}
      />
      <ConfirmDialog {...confirmation.dialog} />
    </div>
  )
}
