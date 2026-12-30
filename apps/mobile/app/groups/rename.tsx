import { useState } from 'react'
import { useRouter } from 'expo-router'
import { Button, Input } from '@bitdrop/components'
import { MAX_GROUP_NAME_LEN, renameGroup, useGroup, useGroupStore } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Layout } from '@/src/components'
import { useToast } from '@/src/components/Toast'

export default function GroupRenameScreen() {
  const { t } = useTranslation(['groups', 'common'])
  const router = useRouter()
  const toast = useToast()
  const group = useGroup(useGroupStore((s) => s.openGroupId))
  const [name, setName] = useState(group?.name ?? '')
  const [busy, setBusy] = useState(false)
  const trimmed = name.trim()

  const save = async () => {
    if (!group) return
    setBusy(true)
    const renamed = await renameGroup(group.id, trimmed)
    setBusy(false)
    if (renamed) router.back()
    else toast.show({ title: t('groups:actionFailed'), tone: 'error' })
  }

  return (
    <Layout hasNativeHeader contentGap={22}>
      <Input
        label={t('groups:groupName')}
        autoCapitalize='sentences'
        autoFocus
        maxLength={MAX_GROUP_NAME_LEN}
        disabled={busy}
        value={name}
        onChange={(event: { target: { value: string } }) => setName(event.target.value)}
      />
      <Button
        disabled={busy || trimmed.length === 0 || trimmed === group?.name}
        loading={busy}
        onClick={() => void save()}
        size='lg'
        variant='primary'
        width='full'
      >
        {t('common:actions.save')}
      </Button>
    </Layout>
  )
}
