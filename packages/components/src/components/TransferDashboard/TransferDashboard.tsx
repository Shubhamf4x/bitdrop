import { html } from 'react-strict-dom'
import { CheckIcon } from '../../icons'
import { useTheme } from '../../theme'
import { LiquidProgress } from '../LiquidProgress'
import { styles } from './styles'

export interface TransferStat {
  key: string
  label: string
  value: string
}

export interface TransferDashboardProps {
  percent: number
  title: string
  label: string
  stats: TransferStat[]
  active?: boolean
  complete?: boolean
  size?: number
}

export function TransferDashboard({
  percent,
  title,
  label,
  stats,
  active = false,
  complete = false,
  size = 104
}: TransferDashboardProps) {
  const { theme } = useTheme()
  const c = theme.colors

  return (
    <html.div style={styles.root}>
      <LiquidProgress
        percent={complete ? 100 : percent}
        color={complete ? c.colorSuccess : c.colorMarkTint}
        label={label}
        size={size}
        flowing={active}
      >
        {complete ? (
          <CheckIcon size={Math.round(size * 0.4)} color={c.colorTextPrimary} />
        ) : (
          <html.span style={styles.percent}>{`${percent}%`}</html.span>
        )}
      </LiquidProgress>
      <html.div style={styles.body}>
        <html.p style={[styles.title, complete && styles.titleComplete]}>{title}</html.p>
        <html.div style={styles.stats}>
          {stats.map((stat) => (
            <html.div key={stat.key} style={styles.stat}>
              <html.span style={styles.statLabel}>{stat.label}</html.span>
              <html.span style={styles.statValue}>{stat.value}</html.span>
            </html.div>
          ))}
        </html.div>
      </html.div>
    </html.div>
  )
}
