import { createContext, createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

interface SentState {
  disabled?: boolean
}

const sent = vi.hoisted((): { states: (SentState | undefined)[] } => {
  Object.assign(globalThis, { __DEV__: false })
  return { states: [] }
})

vi.mock('react-native', () => {
  const Plain = ({ children }: { children?: ReactNode }) => children ?? null
  const Pressable = (props: {
    accessibilityState?: SentState
    disabled?: boolean
    children?: ReactNode
  }) => {
    sent.states.push(
      props.disabled == null
        ? props.accessibilityState
        : { ...props.accessibilityState, disabled: props.disabled }
    )
    return props.children ?? null
  }
  class Value {
    interpolate() {
      return 1
    }
  }
  return {
    AccessibilityInfo: {},
    Animated: { Value, createAnimatedComponent: (component: unknown) => component, View: Plain },
    Easing: {},
    Image: Plain,
    Platform: {
      OS: 'android',
      constants: { reactNativeVersion: { major: 0, minor: 85, patch: 3 } },
      select: (options: Record<string, unknown>) => options.android
    },
    Pressable,
    StyleSheet: { create: (styles: unknown) => styles },
    Text: Plain,
    TextInput: Plain,
    View: Plain,
    experimental_LayoutConformance: Plain,
    useColorScheme: () => 'dark',
    useWindowDimensions: () => ({ width: 400, height: 800, scale: 1, fontScale: 1 })
  }
})

vi.mock('react-native/Libraries/Text/TextAncestor', () => ({
  default: createContext(false)
}))
vi.mock('react-native/Libraries/Components/View/ViewNativeComponent', () => ({
  default: ({ children }: { children?: ReactNode }) => children ?? null
}))

vi.mock('react-strict-dom', async () =>
  vi.importActual('../../../../../node_modules/react-strict-dom/dist/native/index.js')
)

vi.mock('../../theme', () => ({ useTheme: () => ({ theme: { colors: {} } }) }))
vi.mock('../Spinner', () => ({ Spinner: () => null }))
vi.mock('../Tooltip', () => ({ Tooltip: () => null }))

import { Button } from './Button'

describe('Button on Android', () => {
  beforeEach(() => {
    sent.states = []
  })

  it.each([
    [{ disabled: true }, true],
    [{ loading: true }, true],
    [{ disabled: false }, false],
    [{}, false]
  ])('tells the phone whether %o can be pressed', (props, disabled) => {
    renderToStaticMarkup(createElement(Button, props, 'Join'))
    expect(sent.states.at(-1)?.disabled).toBe(disabled)
  })
})
