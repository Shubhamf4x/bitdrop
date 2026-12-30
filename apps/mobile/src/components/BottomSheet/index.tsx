import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { BottomSheetModal, BottomSheetView } from '@expo/ui/community/bottom-sheet'
import { useTheme } from '@bitdrop/components'
import { BottomSheetHeader } from '../BottomSheetHeader'

interface BottomSheetProps {
  open: boolean
  onClose: () => void
  title?: string
  subtitle?: string
  onBack?: () => void
  onDismiss?: () => void
  sheetStyle?: StyleProp<ViewStyle>
  children: ReactNode
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  onBack,
  onDismiss,
  sheetStyle,
  children
}: BottomSheetProps) {
  const { theme } = useTheme()
  const c = theme.colors
  const sheetRef = useRef<BottomSheetModal>(null)
  const [opening, setOpening] = useState({ open, count: 0 })
  const latest = useRef(0)

  if (opening.open !== open) {
    setOpening({ open, count: open ? opening.count + 1 : opening.count })
  }

  useEffect(() => {
    latest.current = opening.count
    if (open) sheetRef.current?.present()
    else sheetRef.current?.dismiss()
  }, [open, opening.count])

  return (
    <BottomSheetModal
      key={opening.count}
      ref={sheetRef}
      enableDynamicSizing
      enablePanDownToClose
      keyboardBehavior='interactive'
      onClose={() => {
        if (latest.current !== opening.count) return
        onClose()
        onDismiss?.()
      }}
      backgroundStyle={{ backgroundColor: c.colorBackground }}
      handleIndicatorStyle={{ backgroundColor: c.colorBorderStrong }}
    >
      <BottomSheetView style={[styles.body, sheetStyle]}>
        <View style={styles.header}>
          <BottomSheetHeader
            title={title ?? ''}
            subtitle={subtitle}
            onBack={onBack}
            onClose={() => sheetRef.current?.dismiss()}
          />
        </View>
        {children}
      </BottomSheetView>
    </BottomSheetModal>
  )
}

const styles = StyleSheet.create({
  body: { paddingBottom: 44, gap: 16 },
  header: { paddingHorizontal: 16, paddingTop: 12 }
})
