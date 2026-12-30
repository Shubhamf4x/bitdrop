import { css, html } from 'react-strict-dom'
import { ThemeType, useTheme } from '../../theme'
import { createSky } from './sky'

export interface NightSkyProps {
  calm?: boolean
}

const VIEW_WIDTH = 1440
const VIEW_HEIGHT = 900
const sky = createSky(VIEW_WIDTH, VIEW_HEIGHT)

const twinkle = css.keyframes({
  '0%': { opacity: 1 },
  '50%': { opacity: 0.25 },
  '100%': { opacity: 1 }
})

const styles = css.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    pointerEvents: 'none'
  },
  star: {
    position: 'absolute',
    animationName: twinkle,
    animationDuration: '3800ms',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-in-out'
  }
})

export function NightSky({ calm = false }: NightSkyProps) {
  const { theme, themeType } = useTheme()
  const c = theme.colors
  const isLight = themeType === ThemeType.Light
  const starColor = isLight ? c.colorMarkTint : c.colorTextPrimary

  return (
    <html.div aria-hidden style={styles.root}>
      <svg
        width='100%'
        height='100%'
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        preserveAspectRatio='xMidYMid slice'
        style={{ display: 'block' }}
      >
        {sky.blobs.map((path, i) =>
          calm && i === 0 ? null : (
            <path
              key={path}
              d={path}
              fill={isLight ? c.colorBackgroundSubtle : c.colorSurfacePrimary}
              opacity={isLight ? 0.38 : 0.5}
            />
          )
        )}
        {sky.stars.map((star, i) => (
          <circle
            key={i}
            cx={star.x}
            cy={star.y}
            r={star.r}
            fill={starColor}
            opacity={star.alpha}
          />
        ))}
      </svg>
      {sky.twinkles.map((star, i) => (
        <html.div
          key={i}
          style={[
            styles.star,
            {
              left: `${(star.x / VIEW_WIDTH) * 100}%`,
              top: `${(star.y / VIEW_HEIGHT) * 100}%`,
              width: star.r * 2,
              height: star.r * 2,
              borderRadius: star.r,
              backgroundColor: starColor,
              boxShadow: `0 0 ${star.r * 4}px ${starColor}`,
              animationDelay: `${i * -430}ms`
            } as never
          ]}
        />
      ))}
    </html.div>
  )
}
