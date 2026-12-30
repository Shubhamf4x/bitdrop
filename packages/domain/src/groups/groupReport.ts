import type { GroupFileView, GroupMemberView, GroupView } from '@bitdrop/core'
import { contactEmail } from '../constants/links'

export type GroupReport = { file: GroupFileView } | { member: GroupMemberView }

export function getGroupReportUrl(group: GroupView, report: GroupReport): string {
  const person =
    'file' in report
      ? { name: report.file.authorName, key: report.file.authorKey }
      : { name: report.member.name, key: report.member.key }
  const details = [
    `Group: ${group.name}`,
    `Group ID: ${group.id}`,
    `Person: ${person.name}`,
    `Person ID: ${person.key}`,
    ...('file' in report ? [`File: ${report.file.name}`, `File ID: ${report.file.id}`] : [])
  ]
  const body = ['', '', '---', ...details].join('\r\n')
  return `mailto:${contactEmail}?subject=${encodeURIComponent('Bitdrop report')}&body=${encodeURIComponent(body)}`
}
