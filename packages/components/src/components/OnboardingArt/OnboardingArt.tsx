import type { ReactNode } from 'react'
import { css, html } from 'react-strict-dom'
import {
  FileTextIcon,
  ImageIcon,
  LaptopIcon,
  LockIcon,
  QrCodeIcon,
  SmartphoneIcon,
  VideoIcon
} from '../../icons'
import { useTheme } from '../../theme'
import { tokens } from '../../theme/tokens.css'

export interface OnboardingArtProps {
  kind: 'welcome' | 'receive' | 'private'
}

const styles = css.create({
  column: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.space6 },
  row: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: tokens.space4 },
  tile: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 84,
    height: 84,
    borderRadius: 24,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: tokens.colorBorderStrong,
    backgroundColor: tokens.colorBackgroundSubtle
  },
  tileSmall: { width: 64, height: 64, borderRadius: 22 },
  tileLarge: { width: 132, height: 132, borderRadius: 32 },
  badge: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: tokens.colorAccent
  },
  line: { width: 28, height: 3, borderRadius: 2, backgroundColor: tokens.colorInfo }
})

export function OnboardingArt({ kind }: OnboardingArtProps) {
  const { theme } = useTheme()
  const c = theme.colors
  const tile = (icon: ReactNode, size?: 'small' | 'large') => (
    <html.div
      style={[
        styles.tile,
        size === 'small' && styles.tileSmall,
        size === 'large' && styles.tileLarge
      ]}
    >
      {icon}
    </html.div>
  )

  if (kind === 'welcome') {
    return (
      <html.div style={styles.column}>
        <html.div style={styles.row}>
          {tile(<ImageIcon size={26} color={c.colorInfo} />, 'small')}
          {tile(<VideoIcon size={26} color={c.colorInfo} />, 'small')}
          {tile(<FileTextIcon size={26} color={c.colorInfo} />, 'small')}
        </html.div>
      </html.div>
    )
  }

  if (kind === 'receive') {
    return (
      <html.div style={styles.row}>
        {tile(<QrCodeIcon size={76} color={c.colorTextPrimary} />, 'large')}
        <html.div style={styles.line} />
        {tile(<SmartphoneIcon size={40} color={c.colorInfo} />)}
      </html.div>
    )
  }

  return (
    <html.div style={styles.row}>
      {tile(<LaptopIcon size={40} color={c.colorInfo} />)}
      <html.div style={styles.line} />
      <html.div style={styles.badge}>
        <LockIcon size={20} color={c.colorOnAccent} />
      </html.div>
      <html.div style={styles.line} />
      {tile(<SmartphoneIcon size={40} color={c.colorInfo} />)}
    </html.div>
  )
}
