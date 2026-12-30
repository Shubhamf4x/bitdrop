import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useReducedMotion } from '../../motion'
import { useTheme } from '../../theme'
import { RING_WIDTH, WAVE_HEIGHT, WAVE_LAYERS, waterOffset, wavePath } from './wave'

export interface LiquidProgressProps {
  percent: number
  color: string
  label: string
  size?: number
  flowing?: boolean
  children?: ReactNode
}

export function LiquidProgress({
  percent,
  color,
  label,
  size = 112,
  flowing = true,
  children
}: LiquidProgressProps) {
  const inner = size - RING_WIDTH * 2
  const { theme } = useTheme()
  const reduced = useReducedMotion()
  const moving = flowing && !reduced
  const level = useRef(new Animated.Value(waterOffset(inner, percent))).current
  const shifts = useRef(WAVE_LAYERS.map(() => new Animated.Value(0))).current

  useEffect(() => {
    const toValue = waterOffset(inner, percent)
    if (reduced) {
      level.setValue(toValue)
      return
    }
    const animation = Animated.timing(level, {
      toValue,
      duration: 500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    })
    animation.start()
    return () => animation.stop()
  }, [level, percent, reduced, inner])

  useEffect(() => {
    if (!moving) return
    const animations = WAVE_LAYERS.map((layer, i) =>
      Animated.loop(
        Animated.timing(shifts[i], {
          toValue: 1,
          duration: layer.durationMs,
          easing: Easing.linear,
          useNativeDriver: true
        })
      )
    )
    animations.forEach((animation) => animation.start())
    return () => animations.forEach((animation) => animation.stop())
  }, [moving, shifts])

  return (
    <View
      accessible
      accessibilityRole='progressbar'
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      style={[
        styles.orb,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: theme.colors.colorSurfaceTertiary,
          backgroundColor: theme.colors.colorBackgroundDeep
        }
      ]}
    >
      <Animated.View
        style={[styles.layer, { width: inner, height: inner, transform: [{ translateY: level }] }]}
      >
        {WAVE_LAYERS.map((layer, i) => (
          <Animated.View
            key={layer.durationMs}
            style={[
              styles.layer,
              {
                width: inner * 2,
                opacity: layer.opacity,
                transform: [
                  {
                    translateX: shifts[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: layer.reverse ? [-inner, 0] : [0, -inner]
                    })
                  }
                ]
              }
            ]}
          >
            <Svg width={inner * 2} height={inner + WAVE_HEIGHT}>
              <Path d={wavePath(inner)} fill={color} />
            </Svg>
          </Animated.View>
        ))}
      </Animated.View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  orb: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: RING_WIDTH
  },
  layer: { position: 'absolute', left: 0, top: 0 }
})
