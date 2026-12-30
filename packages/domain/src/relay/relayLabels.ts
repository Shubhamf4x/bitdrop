import type { Translate } from '../i18n'
import type { TransferConnectionType } from '../transfer/types'
import { features } from '../constants/features'
import { RELAY_MODES, type RelayMode, type RelayTestState } from './useRelaySettings'

const CONNECTED_STATUS_KEYS: Record<TransferConnectionType, string> = {
  direct: 'common:status.connected',
  relay: 'common:status.connectedViaRelay',
  'own-relay': 'common:status.connectedViaOwnRelay'
}

export function connectedStatusLabel(
  t: Translate,
  connection: TransferConnectionType | null
): string {
  return t(connection ? CONNECTED_STATUS_KEYS[connection] : 'common:status.connected')
}

export interface RelayModeLabel {
  label: string
  caption: string
}

export interface RelaySettingsLabels {
  visibleModes: RelayMode[]
  showFallback: boolean
  groupLabel: string
  modes: Record<RelayMode, RelayModeLabel>
  selfhostTitle: string
  selfhostDescription: string
  placeholder: string
  apply: string
  clear: string
  fallbackTitle: string
  fallbackStay: RelayModeLabel
  fallbackBuiltin: RelayModeLabel
  commitFailed: string
}

export function relaySettingsLabels(t: Translate): RelaySettingsLabels {
  const mode = (name: RelayMode): RelayModeLabel => ({
    label: t(`settings:relay.mode.${name}.label`),
    caption: t(`settings:relay.mode.${name}.caption`)
  })

  return {
    visibleModes: features.relay ? RELAY_MODES : ['builtin', 'custom'],
    showFallback: features.relay,
    groupLabel: t('settings:rows.connection'),
    modes: {
      builtin: features.relay
        ? mode('builtin')
        : { label: t('settings:relay.direct.label'), caption: t('settings:relay.direct.caption') },
      custom: mode('custom'),
      off: mode('off')
    },
    selfhostTitle: t('settings:relay.selfhost.label'),
    selfhostDescription: t('settings:relay.selfhost.description'),
    placeholder: t('settings:relay.selfhost.placeholder'),
    apply: t('settings:relay.selfhost.apply'),
    clear: t('settings:relay.selfhost.clear'),
    fallbackTitle: t('settings:relay.selfhost.fallback.title'),
    fallbackStay: {
      label: t('settings:relay.selfhost.fallback.stay.label'),
      caption: t('settings:relay.selfhost.fallback.stay.caption')
    },
    fallbackBuiltin: {
      label: t('settings:relay.selfhost.fallback.builtin.label'),
      caption: t('settings:relay.selfhost.fallback.builtin.caption')
    },
    commitFailed: t('settings:relay.selfhost.failed')
  }
}

export function relayErrorText(t: Translate, error: string | null): string | undefined {
  if (!error) return undefined
  return t(`settings:relay.selfhost.${error}`)
}

export function relayTestText(
  t: Translate,
  testState: RelayTestState,
  testMs: number | null
): string | undefined {
  if (testState !== 'ok') return undefined
  return t('settings:relay.selfhost.testOk', { ms: testMs ?? 0 })
}
