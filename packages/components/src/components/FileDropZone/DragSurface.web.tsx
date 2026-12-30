import type { ReactNode, DragEventHandler } from 'react'

export interface DragSurfaceProps {
  children: ReactNode
  onDragLeave?: DragEventHandler<HTMLDivElement>
  onDragOver?: DragEventHandler<HTMLDivElement>
  onDrop?: DragEventHandler<HTMLDivElement>
}

export function DragSurface({ children, onDragLeave, onDragOver, onDrop }: DragSurfaceProps) {
  return (
    <div onDragLeave={onDragLeave} onDragOver={onDragOver} onDrop={onDrop}>
      {children}
    </div>
  )
}
