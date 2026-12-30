import { useTheme } from '../theme'

export function useIconColor(color: string | undefined): string {
  const { theme } = useTheme()
  if (!color || color === 'currentColor') {
    return theme.colors.colorTextSecondary
  }
  return color
}
