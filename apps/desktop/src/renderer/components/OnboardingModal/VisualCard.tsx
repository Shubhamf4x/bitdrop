import type { ReactNode } from 'react'
import { NightSky } from '@bitdrop/components'

interface VisualCardProps {
  height?: string
  children: ReactNode
}

export function VisualCard({
  height = 'min-h-[140px] max-h-[340px] flex-1',
  children
}: VisualCardProps) {
  return (
    <div
      className={`app-backdrop relative w-full overflow-hidden rounded-2xl border border-border-primary ${height}`}
    >
      <NightSky />
      {children}
    </div>
  )
}
