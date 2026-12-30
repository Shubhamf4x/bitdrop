import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Badge, Button, LinkRow, useTheme } from '@bitdrop/components'
import { LinkIcon, PlusIcon, UsersIcon } from '@bitdrop/components/icons'
import {
  getGroupName,
  getGroupSummary,
  openGroup,
  useGroupsReady,
  useGroupStore,
  type GroupEntryMode
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Layout, Planet, useTabBarHeight } from '@/src/components'
import { lightTap } from '@/src/haptics'

export default function GroupsScreen() {
  const { t } = useTranslation(['groups'])
  const { theme } = useTheme()
  const c = theme.colors
  const router = useRouter()
  const tabBarHeight = useTabBarHeight()
  const groups = useGroupStore((s) => s.groups)
  const loaded = useGroupsReady()

  const open = (groupId: string) => {
    lightTap()
    openGroup(groupId)
    router.push('/groups/detail')
  }

  const startEntry = (mode: GroupEntryMode) => {
    lightTap()
    router.push({ pathname: '/groups/entry', params: { mode } })
  }

  return (
    <Layout
      title={t('groups:title')}
      description={t('groups:intro')}
      onMenuPress={() => router.push('/settings')}
      planet={
        <Planet
          pose={groups.length === 0 ? 'wave' : undefined}
          dome={groups.length === 0 ? 176 : 150}
          compactDome={144}
          inset={tabBarHeight}
        >
          <Button
            disabled={!loaded}
            onClick={() => startEntry('create')}
            size='lg'
            variant='primary'
            icon={<PlusIcon size={18} />}
          >
            {t('groups:create')}
          </Button>
          <Button
            disabled={!loaded}
            onClick={() => startEntry('join')}
            size='md'
            variant='secondary'
            icon={<LinkIcon size={16} />}
          >
            {t('groups:join')}
          </Button>
        </Planet>
      }
    >
      <View style={styles.list}>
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
            onPress={() => open(group.id)}
          />
        ))}
      </View>
    </Layout>
  )
}

const styles = StyleSheet.create({
  list: { gap: 8 }
})
