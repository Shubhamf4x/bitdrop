import { useEffect, useRef } from 'react'
import { Animated, Easing, type ImageSourcePropType } from 'react-native'
import { useReducedMotion } from '@bitdrop/components'
import lost from '../../../../assets/art/bit-lost.webp'
import parcel from '../../../../assets/art/bit-parcel.webp'
import seek from '../../../../assets/art/bit-seek.webp'
import wave from '../../../../assets/art/bit.webp'

export type MascotPose = 'wave' | 'parcel' | 'seek' | 'lost'

const images: Record<MascotPose, ImageSourcePropType> = { wave, parcel, seek, lost }

const SWAY_MS = 2500

interface MascotProps {
  pose: MascotPose
  width: number
  floating?: boolean
}

export function Mascot({ pose, width, floating = false }: MascotProps) {
  const reduced = useReducedMotion()
  const moving = floating && !reduced
  const sway = useRef(new Animated.Value(0.5)).current

  useEffect(() => {
    if (!moving) {
      sway.setValue(0.5)
      return
    }
    const step = (toValue: number) =>
      Animated.timing(sway, {
        toValue,
        duration: SWAY_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true
      })
    const animation = Animated.loop(Animated.sequence([step(1), step(0)]))
    animation.start()
    return () => animation.stop()
  }, [moving, sway])

  return (
    <Animated.Image
      source={images[pose]}
      accessible={false}
      style={{
        width,
        height: (width * 460) / 500,
        transformOrigin: '50% 96%',
        transform: [
          { rotate: sway.interpolate({ inputRange: [0, 1], outputRange: ['-1.8deg', '1.8deg'] }) }
        ]
      }}
    />
  )
}
