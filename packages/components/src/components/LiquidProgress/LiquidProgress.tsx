import type { ReactNode } from 'react'
import { css, html } from 'react-strict-dom'
import { tokens } from '../../theme/tokens.css'
import { RING_WIDTH, WAVE_HEIGHT, WAVE_LAYERS, waterOffset, wavePath } from './wave'

export interface LiquidProgressProps {
  percent: number
  color: string
  label: string
  size?: number
  flowing?: boolean
  children?: ReactNode
}

const flow = css.keyframes({
  '0%': { transform: 'translateX(0%)' },
  '100%': { transform: 'translateX(-50%)' }
})

const styles = css.create({
  orb: {
    position: 'relative',
    overflow: 'hidden',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderStyle: 'solid',
    borderColor: tokens.colorSurfaceTertiary,
    backgroundColor: tokens.colorBackgroundDeep
  },
  water: {
    position: 'absolute',
    left: 0,
    top: 0,
    transitionDuration: '500ms',
    transitionProperty: 'transform',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)'
  },
  wave: {
    position: 'absolute',
    left: 0,
    top: 0
  },
  content: {
    position: 'relative'
  }
})

export function LiquidProgress({
  percent,
  color,
  label,
  size = 112,
  flowing = true,
  children
}: LiquidProgressProps) {
  const inner = size - RING_WIDTH * 2

  return (
    <html.div
      role='progressbar'
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      style={[styles.orb, { width: size, height: size, borderRadius: size / 2 } as never]}
    >
      <html.div
        style={[
          styles.water,
          {
            width: inner,
            height: inner,
            transform: `translateY(${waterOffset(inner, percent)}px)`
          } as never
        ]}
      >
        {WAVE_LAYERS.map((layer) => (
          <html.div
            key={layer.durationMs}
            style={[
              styles.wave,
              {
                width: inner * 2,
                opacity: layer.opacity,
                ...(flowing
                  ? {
                      animationName: flow,
                      animationDuration: `${layer.durationMs}ms`,
                      animationIterationCount: 'infinite',
                      animationTimingFunction: 'linear',
                      animationDirection: layer.reverse ? 'reverse' : 'normal'
                    }
                  : {})
              } as never
            ]}
          >
            <svg
              width={inner * 2}
              height={inner + WAVE_HEIGHT}
              fill={color}
              aria-hidden='true'
              style={{ display: 'block' }}
            >
              <path d={wavePath(inner)} />
            </svg>
          </html.div>
        ))}
      </html.div>
      <html.div style={styles.content}>{children}</html.div>
    </html.div>
  )
}
