import { useSafeAreaInsets } from 'react-native-safe-area-context'

const TAB_BAR_CONTENT = 66

export function useTabBarHeight() {
  const insets = useSafeAreaInsets()
  return TAB_BAR_CONTENT + insets.bottom
}
