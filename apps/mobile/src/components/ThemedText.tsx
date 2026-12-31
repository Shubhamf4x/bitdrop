import { StyleSheet, Text as NativeText, type TextProps } from 'react-native'
import { APP_FONT_FAMILY } from '@bitdrop/components'

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[styles.font, style]} />
}

const styles = StyleSheet.create({ font: { fontFamily: APP_FONT_FAMILY } })
