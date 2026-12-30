import { Tabs } from 'expo-router/js-tabs'
import { DownloadIcon, SendIcon, UsersIcon } from '@bitdrop/components/icons'
import { APP_FONT_FAMILY, useTheme } from '@bitdrop/components'
import { useUnreadGroups } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTabBarHeight } from '@/src/components/tabBar'

const ICON_SIZE = 23

export default function TabLayout() {
  const { t } = useTranslation(['common', 'groups'])
  const { theme } = useTheme()
  const c = theme.colors
  const unreadGroups = useUnreadGroups()
  const insets = useSafeAreaInsets()
  const height = useTabBarHeight()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: c.colorTextPrimary,
        tabBarInactiveTintColor: c.colorTextFaint,
        tabBarLabelStyle: {
          fontSize: 11.5,
          fontWeight: '500',
          fontFamily: APP_FONT_FAMILY
        },
        tabBarItemStyle: { paddingTop: 9, paddingBottom: 7 },
        tabBarStyle: {
          position: 'absolute',
          height,
          paddingBottom: insets.bottom,
          borderTopWidth: 0,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          elevation: 0,
          shadowOpacity: 0,
          backgroundColor: c.colorBackgroundSubtle
        },
        sceneStyle: { backgroundColor: c.colorBackground }
      }}
    >
      <Tabs.Screen
        name='send/index'
        options={{
          title: t('common:labels.send'),
          tabBarIcon: ({ color }) => <SendIcon size={ICON_SIZE} color={String(color)} />
        }}
      />
      <Tabs.Screen
        name='receive/index'
        options={{
          title: t('common:labels.receive'),
          tabBarIcon: ({ color }) => <DownloadIcon size={ICON_SIZE} color={String(color)} />
        }}
      />
      <Tabs.Screen
        name='groups/index'
        options={{
          title: t('groups:title'),
          tabBarBadge: unreadGroups ? '' : undefined,
          tabBarBadgeStyle: {
            backgroundColor: c.colorInfo,
            minWidth: 9,
            maxHeight: 9,
            borderRadius: 5,
            top: 2
          },
          tabBarIcon: ({ color }) => <UsersIcon size={ICON_SIZE} color={String(color)} />
        }}
      />
    </Tabs>
  )
}
