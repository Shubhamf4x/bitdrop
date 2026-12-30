import React, { PropsWithChildren } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NightSky, StatusState, useTheme } from '@bitdrop/components'
import type { ConnectStatus } from '@bitdrop/domain'
import { Mascot, type MascotPose } from '@/src/components/Mascot'

interface ReceiveStatusViewProps {
  status: ConnectStatus
  pose: MascotPose
  footer?: React.ReactElement
}

export function ReceiveStatusView({
  status,
  pose,
  footer,
  children
}: PropsWithChildren<ReceiveStatusViewProps>) {
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.colorBackground,
          paddingBottom: insets.bottom + 8
        }
      ]}
    >
      <NightSky calm />
      <View style={styles.body}>
        <Mascot pose={pose} width={210} floating />
        <StatusState {...status}>{children}</StatusState>
      </View>

      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    paddingHorizontal: 24
  },
  footer: {
    gap: 6,
    paddingTop: 12,
    paddingHorizontal: 16
  }
})
