import { Host, Switch as ComposeSwitch } from '@expo/ui/jetpack-compose'
import { StyleSheet } from 'react-native'
import { useTheme } from '../../theme'
import { ToggleSwitchRow } from './ToggleSwitchRow'
import type { ToggleSwitchProps } from './types'

export function ToggleSwitch({
  checked = false,
  onChange,
  label,
  description,
  disabled = false,
  'aria-label': ariaLabel
}: ToggleSwitchProps) {
  const { theme } = useTheme()
  const c = theme.colors

  const handleToggle = () => {
    if (!disabled && onChange) onChange(!checked)
  }

  return (
    <ToggleSwitchRow
      label={label}
      description={description}
      disabled={disabled}
      accessibilityLabel={ariaLabel ?? label}
      onToggle={handleToggle}
    >
      <Host style={styles.host}>
        <ComposeSwitch
          value={checked}
          enabled={!disabled}
          onCheckedChange={onChange}
          colors={{
            checkedTrackColor: c.colorMarkTint,
            checkedThumbColor: c.colorControlKnob,
            checkedBorderColor: c.colorMarkTint,
            checkedIconColor: c.colorMarkTint,
            uncheckedTrackColor: c.colorSurfaceTertiary,
            uncheckedThumbColor: c.colorControlKnob,
            uncheckedBorderColor: c.colorBorderStrong,
            uncheckedIconColor: c.colorSurfaceTertiary
          }}
        />
      </Host>
    </ToggleSwitchRow>
  )
}

const styles = StyleSheet.create({
  host: { width: 52, height: 32 }
})
