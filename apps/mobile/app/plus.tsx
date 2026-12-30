import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native'
import {
  Button,
  darkTheme,
  DEFAULT_PALETTE,
  PALETTE_NAMES,
  paletteThemes,
  useTheme,
  type PaletteName
} from '@bitdrop/components'
import { CheckIcon } from '@bitdrop/components/icons'
import {
  buyPlus,
  FREE_GROUPS,
  MAX_GROUPS,
  PLUS_NAME,
  refreshPlus,
  usePlusStore
} from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { Layout } from '@/src/components'
import { Text } from '@/src/components/ThemedText'
import { useToast } from '@/src/components/Toast'
import { chooseAppIcon, choosePalette, useAppIcon, usePalette } from '@/src/lifecycle/plus'
import emberIcon from '@/assets/images/app-icons/ember.webp'
import forestIcon from '@/assets/images/app-icons/forest.webp'
import oceanIcon from '@/assets/images/app-icons/ocean.webp'
import roseIcon from '@/assets/images/app-icons/rose.webp'
import violetIcon from '@/assets/images/app-icons/violet.webp'

const APP_ICONS: Record<PaletteName, ImageSourcePropType> = {
  violet: violetIcon,
  ocean: oceanIcon,
  forest: forestIcon,
  ember: emberIcon,
  rose: roseIcon
}

function swatchColors(name: PaletteName) {
  return (name === DEFAULT_PALETTE ? darkTheme : paletteThemes[name].dark).colors
}

export default function PlusScreen() {
  const { t } = useTranslation(['settings'])
  const { theme } = useTheme()
  const c = theme.colors
  const toast = useToast()
  const plus = usePlusStore()
  const palette = usePalette()
  const icon = useAppIcon()

  const pickIcon = (name: PaletteName) => {
    if (name === icon) return
    chooseAppIcon(name)
      .then(() => toast.show({ title: t('settings:plus.iconChanged') }))
      .catch(() => toast.show({ title: t('settings:plus.failed'), tone: 'error' }))
  }

  const status = plus.pending
    ? t('settings:plus.pending')
    : plus.failed
      ? t('settings:plus.failed')
      : plus.owned
        ? t('settings:plus.active')
        : plus.offered
          ? t('settings:plus.once')
          : t('settings:plus.unavailable')

  const cardStyle = { backgroundColor: c.colorBackgroundSubtle, borderColor: c.colorBorderPrimary }

  const picker = (
    title: string,
    selected: PaletteName,
    onPick: (name: PaletteName) => void,
    render: (name: PaletteName) => React.ReactNode
  ) => (
    <View style={[styles.card, cardStyle]}>
      <Text style={[styles.cardTitle, { color: c.colorTextPrimary }]}>{title}</Text>
      <View accessibilityRole='radiogroup' style={[styles.choices, !plus.owned && styles.locked]}>
        {PALETTE_NAMES.map((name) => (
          <Pressable
            key={name}
            accessibilityRole='radio'
            accessibilityLabel={t(`settings:plus.colors.${name}`)}
            accessibilityState={{ checked: name === selected, disabled: !plus.owned }}
            disabled={!plus.owned}
            onPress={() => onPick(name)}
            style={styles.choice}
          >
            <View
              style={[
                styles.ring,
                { borderColor: name === selected ? c.colorTextPrimary : 'transparent' }
              ]}
            >
              {render(name)}
            </View>
            <Text numberOfLines={1} style={[styles.choiceLabel, { color: c.colorTextMuted }]}>
              {t(`settings:plus.colors.${name}`)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  )

  return (
    <Layout hasNativeHeader contentGap={16}>
      <View style={[styles.card, cardStyle]}>
        <Text style={[styles.title, { color: c.colorTextPrimary }]}>{PLUS_NAME}</Text>
        {[
          t('settings:plus.groups', { max: MAX_GROUPS, count: FREE_GROUPS }),
          t('settings:plus.themes'),
          t('settings:plus.icons')
        ].map((line) => (
          <View key={line} style={styles.benefit}>
            <CheckIcon size={18} color={c.colorSuccess} />
            <Text style={[styles.benefitText, { color: c.colorTextSecondary }]}>{line}</Text>
          </View>
        ))}
        <Text style={[styles.note, { color: c.colorTextMuted }]}>{t('settings:plus.free')}</Text>
      </View>

      <Text accessibilityLiveRegion='polite' style={[styles.status, { color: c.colorTextMuted }]}>
        {status}
      </Text>
      {plus.owned ? null : (
        <>
          {plus.offered && plus.price ? (
            <Button
              disabled={plus.pending}
              loading={plus.busy}
              onClick={() => void buyPlus()}
              size='lg'
              variant='primary'
              width='full'
            >
              {t('settings:plus.buy', { price: plus.price })}
            </Button>
          ) : null}
          <Button
            disabled={plus.busy}
            onClick={() => void refreshPlus()}
            size='md'
            variant='ghost'
            width='full'
          >
            {t('settings:plus.restore')}
          </Button>
        </>
      )}

      {picker(t('settings:plus.themeTitle'), palette, choosePalette, (name) => {
        const colors = swatchColors(name)
        return (
          <View style={[styles.swatch, { backgroundColor: colors.colorBackground }]}>
            <View style={[styles.swatchDot, { backgroundColor: colors.colorBorderStrong }]} />
          </View>
        )
      })}
      {picker(t('settings:plus.iconTitle'), icon, pickIcon, (name) => (
        <Image source={APP_ICONS[name]} style={styles.swatch} />
      ))}
    </Layout>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  cardTitle: { fontSize: 15, fontWeight: '600' },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitText: { flex: 1, fontSize: 15, lineHeight: 21 },
  note: { fontSize: 13, lineHeight: 19 },
  status: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  choices: { flexDirection: 'row', justifyContent: 'space-between' },
  locked: { opacity: 0.5 },
  choice: { flex: 1, alignItems: 'center', gap: 6 },
  choiceLabel: { fontSize: 11.5 },
  ring: { borderWidth: 2, borderRadius: 18, padding: 3 },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center'
  },
  swatchDot: { width: 18, height: 18, borderRadius: 9 }
})
