import type { ReactNode } from 'react'
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useTheme } from '@bitdrop/components'
import { planetImages } from './Planet.images'
import { Mascot, type MascotPose } from './Mascot'

interface PlanetProps {
  pose?: MascotPose
  dome?: number
  compactDome?: number
  inset?: number
  children?: ReactNode
}

const IMAGE_RATIO = 760 / 1200
const DOME_TOP_RATIO = 200 / 1200
const MAX_IMAGE_WIDTH = 640
const MAX_OPEN_INSET = 40
const GLOW = 40
const COMPACT_HEIGHT = 700
const COMPACT_DOME = 116
const MASCOT_WIDTH = 132
const MASCOT_FEET = 10

export function Planet({
  pose,
  dome: fullDome = 170,
  compactDome = COMPACT_DOME,
  inset = 0,
  children
}: PlanetProps) {
  const { palette } = useTheme()
  const { width, height: windowHeight } = useWindowDimensions()
  const compact = windowHeight < COMPACT_HEIGHT
  const dome = compact ? Math.min(fullDome, compactDome) : fullDome
  const showMascot = pose !== undefined && !compact
  const visible = dome + Math.min(inset, MAX_OPEN_INSET)
  const imageWidth = Math.max(
    Math.min(width * 1.12, MAX_IMAGE_WIDTH),
    visible / (IMAGE_RATIO - DOME_TOP_RATIO)
  )
  const mascotHeight = (MASCOT_WIDTH * 460) / 500
  const above = showMascot ? mascotHeight : GLOW
  const height = dome + above + inset

  return (
    <View style={{ height }}>
      <Image
        source={planetImages[palette]}
        accessible={false}
        style={{
          position: 'absolute',
          left: (width - imageWidth) / 2,
          top: above - imageWidth * DOME_TOP_RATIO,
          width: imageWidth,
          height: imageWidth * IMAGE_RATIO
        }}
      />
      {showMascot ? (
        <View
          pointerEvents='none'
          style={[styles.mascot, { left: width / 2 - MASCOT_WIDTH / 2 - 22, top: MASCOT_FEET }]}
        >
          <Mascot pose={pose} width={MASCOT_WIDTH} floating />
        </View>
      ) : null}
      {children ? (
        <View style={[styles.content, { top: above, height: dome }]}>{children}</View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  mascot: { position: 'absolute' },
  content: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 18,
    paddingHorizontal: 40
  }
})
