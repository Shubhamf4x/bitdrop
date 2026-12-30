import { useState } from 'react'
import type { GroupFileView, GroupMemberView, GroupView } from '@bitdrop/core'
import type { Translate } from '../i18n'
import { contactEmail } from '../constants/links'
import {
  blockGroupMember,
  deleteGroupFile,
  leaveGroup,
  removeGroupMember,
  resetGroupLink
} from './groupCommands'
import { getGroupReportUrl, type GroupReport } from './groupReport'

export type GroupQuestion =
  | { kind: 'leave' }
  | { kind: 'link' }
  | { kind: 'file'; file: GroupFileView }
  | { kind: 'member'; member: GroupMemberView }
  | { kind: 'block'; member: GroupMemberView }
  | { kind: 'report'; report: GroupReport }

export interface GroupConfirmCopy {
  title: string
  message: string
  confirmLabel: string
  destructive: boolean
}

export function getGroupConfirmCopy(
  t: Translate,
  group: GroupView,
  question: GroupQuestion
): GroupConfirmCopy {
  switch (question.kind) {
    case 'leave':
      return {
        title: t('groups:leave'),
        message: t(
          group.isOwner && group.status === 'active'
            ? 'groups:leaveOwnerMessage'
            : 'groups:leaveMessage'
        ),
        confirmLabel: t('groups:leave'),
        destructive: true
      }
    case 'link':
      return {
        title: t('groups:resetTitle'),
        message: t('groups:resetMessage'),
        confirmLabel: t('groups:resetLink'),
        destructive: false
      }
    case 'member':
      return {
        title: t('groups:removePersonTitle', {
          name: question.member.name || t('groups:someone')
        }),
        message: t('groups:removePersonMessage'),
        confirmLabel: t('groups:removePerson'),
        destructive: true
      }
    case 'block':
      return {
        title: t('groups:blockTitle', { name: question.member.name || t('groups:someone') }),
        message: t('groups:blockMessage'),
        confirmLabel: t('groups:block'),
        destructive: true
      }
    case 'report':
      return {
        title:
          'file' in question.report
            ? t('groups:reportFileTitle')
            : t('groups:reportPersonTitle', {
                name: question.report.member.name || t('groups:someone')
              }),
        message: t('groups:reportMessage', { email: contactEmail }),
        confirmLabel: t('groups:report'),
        destructive: false
      }
    case 'file':
      return {
        title: t('groups:file.removeTitle'),
        message: t('groups:file.removeMessage'),
        confirmLabel: t('groups:removePerson'),
        destructive: true
      }
  }
}

type OpenUrl = (url: string) => Promise<unknown>

function answer(group: GroupView, question: GroupQuestion, openUrl: OpenUrl): Promise<boolean> {
  switch (question.kind) {
    case 'leave':
      return leaveGroup(group.id)
    case 'link':
      return resetGroupLink(group.id)
    case 'member':
      return removeGroupMember(group.id, question.member.key)
    case 'block':
      return blockGroupMember(group.id, question.member.key, true)
    case 'report':
      return openUrl(getGroupReportUrl(group, question.report)).then(
        () => true,
        () => false
      )
    case 'file':
      return deleteGroupFile(group.id, question.file.id)
  }
}

export function useGroupConfirmation(
  t: Translate,
  group: GroupView,
  settle: (task: Promise<boolean>) => void,
  openUrl: OpenUrl
) {
  const [question, setQuestion] = useState<GroupQuestion | null>(null)
  const [open, setOpen] = useState(false)

  return {
    ask: (next: GroupQuestion) => {
      setQuestion(next)
      setOpen(true)
    },
    dialog: {
      ...getGroupConfirmCopy(t, group, question ?? { kind: 'link' }),
      open,
      cancelLabel: t('common:actions.cancel'),
      onCancel: () => setOpen(false),
      onConfirm: () => {
        setOpen(false)
        if (question) settle(answer(group, question, openUrl))
      }
    }
  }
}
