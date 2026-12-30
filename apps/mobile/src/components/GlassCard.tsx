import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme, withAlpha } from '@bitdrop/components'

interface GlassCardProps {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}

export function GlassCard({ children, style }: GlassCardProps) {
  const { theme } = useTheme()
  const c = theme.colors

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: withAlpha(c.colorBackgroundSubtle, 0.72),
          borderColor: withAlpha(c.colorBorderStrong, 0.6),
          borderTopColor: c.colorHighlight
        },
        style
      ]}
    >
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16
  }
})
