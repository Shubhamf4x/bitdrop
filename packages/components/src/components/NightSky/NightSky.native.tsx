import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useReducedMotion } from '../../motion'
import { ThemeType, useTheme } from '../../theme'
import { TWINKLE_DURATION_MS, createSky } from './sky'

const GLOW_RINGS = [1.5, 2, 2.6, 3.3]

export interface NightSkyProps {
  calm?: boolean
}

export const NightSky = memo(function NightSky({ calm = false }: NightSkyProps) {
  const { theme, themeType } = useTheme()
  const c = theme.colors
  const window = useWindowDimensions()
  const [size] = useState({ width: window.width, height: window.height })
  const landscape = window.width > window.height
  const width = landscape ? Math.max(size.width, size.height) : Math.min(size.width, size.height)
  const height = landscape ? Math.min(size.width, size.height) : Math.max(size.width, size.height)
  const sky = useMemo(() => createSky(width, height), [width, height])
  const reduced = useReducedMotion()
  const glow = useRef(new Animated.Value(0)).current
  const isLight = themeType === ThemeType.Light
  const starColor = isLight ? c.colorMarkTint : c.colorTextPrimary

  useEffect(() => {
    if (reduced) {
      glow.setValue(0)
      return
    }
    const step = (toValue: number) =>
      Animated.timing(glow, {
        toValue,
        duration: TWINKLE_DURATION_MS / 2,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true
      })
    const animation = Animated.loop(Animated.sequence([step(1), step(0)]))
    animation.start()
    return () => animation.stop()
  }, [glow, reduced])

  return (
    <View
      pointerEvents='none'
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      style={styles.root}
    >
      <Svg width={width} height={height}>
        {sky.blobs.map((path, i) =>
          calm && i === 0 ? null : (
            <Path
              key={path}
              d={path}
              fill={isLight ? c.colorBackgroundSubtle : c.colorSurfacePrimary}
              opacity={isLight ? 0.38 : 0.5}
            />
          )
        )}
        {sky.stars.map((star, i) => (
          <Circle
            key={i}
            cx={star.x}
            cy={star.y}
            r={star.r}
            fill={starColor}
            opacity={star.alpha}
          />
        ))}
        {sky.twinkles.flatMap((star, i) =>
          GLOW_RINGS.map((ring) => (
            <Circle
              key={`${i}-${ring}`}
              cx={star.x + star.r}
              cy={star.y + star.r}
              r={star.r * ring}
              fill={starColor}
              opacity={0.06}
            />
          ))
        )}
      </Svg>
      {sky.twinkles.map((star, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: star.x,
            top: star.y,
            width: star.r * 2,
            height: star.r * 2,
            borderRadius: star.r,
            backgroundColor: starColor,
            opacity: glow.interpolate({
              inputRange: [0, 1],
              outputRange: i % 2 === 0 ? [1, 0.25] : [0.35, 1]
            })
          }}
        />
      ))}
    </View>
  )
})

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' }
})
