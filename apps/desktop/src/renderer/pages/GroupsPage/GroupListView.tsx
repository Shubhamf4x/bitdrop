import { Badge, Button, LinkRow, useTheme } from '@bitdrop/components'
import { LinkIcon, PlusIcon, UsersIcon } from '@bitdrop/components/icons'
import {
  getGroupName,
  getGroupSummary,
  openGroup,
  useGroupsReady,
  useGroupStore
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { PlanetScene, TransferCardFrame } from '../../components'

interface GroupListViewProps {
  onCreate: () => void
  onJoin: () => void
}

export function GroupListView({ onCreate, onJoin }: GroupListViewProps) {
  const { t } = useTranslation(['groups'])
  const { theme } = useTheme()
  const c = theme.colors
  const groups = useGroupStore((s) => s.groups)
  const loaded = useGroupsReady()

  return (
    <TransferCardFrame title={t('groups:title')} description={t('groups:intro')}>
      <div className='flex h-full min-h-0 flex-col'>
        <PlanetScene pose={groups.length === 0 ? 'wave' : undefined} />
        <div className='relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1'>
          {groups.map((group) => (
            <LinkRow
              key={group.id}
              standalone
              icon={<UsersIcon size={20} color={c.colorTextSecondary} />}
              iconBackground={c.colorSurfacePrimary}
              label={getGroupName(t, group)}
              subtitle={getGroupSummary(t, group)}
              subtitleTone={group.status === 'active' ? 'muted' : 'warning'}
              trailing={
                group.unread > 0 ? (
                  <Badge pill tone='info'>
                    {group.unread}
                  </Badge>
                ) : undefined
              }
              onPress={() => openGroup(group.id)}
            />
          ))}
        </div>
        <div className='relative flex shrink-0 justify-center gap-3 pb-8 pt-4'>
          <Button
            disabled={!loaded}
            onClick={onJoin}
            size='lg'
            variant='secondary'
            icon={<LinkIcon size={18} />}
          >
            {t('groups:join')}
          </Button>
          <Button
            disabled={!loaded}
            onClick={onCreate}
            size='lg'
            variant='primary'
            icon={<PlusIcon size={18} />}
          >
            {t('groups:create')}
          </Button>
        </div>
      </div>
    </TransferCardFrame>
  )
}
