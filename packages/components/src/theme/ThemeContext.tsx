import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { css, html } from 'react-strict-dom'
import { darkTheme } from './themes/dark'
import { lightTheme } from './themes/light'
import { darkThemeStyle } from './themes/dark.css'
import { lightThemeStyle } from './themes/light.css'
import { paletteStyles } from './themes/palettes.css'
import { paletteThemes } from './themes/palettes'
import { DEFAULT_PALETTE, type PaletteName } from './palette'
import { useSystemTheme } from './useSystemTheme'
import { applyDocumentTheme } from './documentTheme'
import {
  SYSTEM_THEME_PREFERENCE,
  resolveThemePreference,
  type ThemePreference
} from './themePreference'
import type { Theme } from './types'
import { ThemeType } from './types'

type HtmlDivStyle = NonNullable<Parameters<typeof html.div>[0]['style']>

function getTheme(type: ThemeType, palette: PaletteName): Theme {
  if (palette !== DEFAULT_PALETTE) return paletteThemes[palette][type]
  switch (type) {
    case ThemeType.Light:
      return lightTheme
    case ThemeType.Dark:
    default:
      return darkTheme
  }
}

function getThemeStyle(type: ThemeType, palette: PaletteName) {
  if (palette !== DEFAULT_PALETTE) return paletteStyles[palette][type]
  switch (type) {
    case ThemeType.Light:
      return lightThemeStyle
    case ThemeType.Dark:
    default:
      return darkThemeStyle
  }
}

const THEME_ROOT_ID = 'as-theme-root'

interface ThemeContextValue {
  theme: Theme
  themeType: ThemeType
  palette: PaletteName
  themePreference: ThemePreference
  setThemePreference: (preference: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: darkTheme,
  themeType: ThemeType.Dark,
  palette: DEFAULT_PALETTE,
  themePreference: SYSTEM_THEME_PREFERENCE,
  setThemePreference: () => {}
})

interface ThemeProviderProps {
  preference?: ThemePreference
  palette?: PaletteName
  onPreferenceChange?: (preference: ThemePreference) => void
  children: ReactNode
}

const styles = css.create({
  root: {
    minHeight: '100%',
    width: '100%',
    display: 'flex',
    flexDirection: 'column'
  }
})

export function ThemeProvider({
  preference: initialPreference = SYSTEM_THEME_PREFERENCE,
  palette = DEFAULT_PALETTE,
  onPreferenceChange,
  children
}: ThemeProviderProps) {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(initialPreference)
  const systemTheme = useSystemTheme()
  const themeType = resolveThemePreference(themePreference, systemTheme)
  const themeStyle = getThemeStyle(themeType, palette)

  useEffect(() => setThemePreferenceState(initialPreference), [initialPreference])

  useEffect(() => applyDocumentTheme(themeType), [themeType])

  useEffect(() => {
    if (typeof document === 'undefined') return

    const themeRoot = document.getElementById(THEME_ROOT_ID)
    if (!themeRoot) return

    const themeClasses = Array.from(themeRoot.classList)
    document.body.classList.add(...themeClasses)

    return () => document.body.classList.remove(...themeClasses)
  }, [themeStyle])

  const setThemePreference = (next: ThemePreference) => {
    setThemePreferenceState(next)
    onPreferenceChange?.(next)
  }

  return (
    <ThemeContext.Provider
      value={{
        theme: getTheme(themeType, palette),
        themeType,
        palette,
        themePreference,
        setThemePreference
      }}
    >
      <html.div
        data-theme={themeType}
        id={THEME_ROOT_ID}
        style={themeStyle as unknown as HtmlDivStyle}
      >
        <html.div style={styles.root}>{children}</html.div>
      </html.div>
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext)
}
