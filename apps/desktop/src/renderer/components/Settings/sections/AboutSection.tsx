import { MenuGroup, MenuItem, useTheme } from '@bitdrop/components'
import {
  ArrowUpRightIcon,
  FileTextIcon,
  LockIcon,
  RotateCwIcon,
  UsersIcon
} from '@bitdrop/components/icons'
import type { IconComponent } from '@bitdrop/components/icons'
import { useTranslation } from '@bitdrop/locales'
import {
  aboutLinkGroups,
  updatesSupported,
  useUpdateView,
  type AboutLinkKey
} from '@bitdrop/domain'
import logo from '../../../../../../../assets/logo.png'
import { bridgeApi } from '../../../api/bridgeApi'
import { updateViewOptions } from '../../../lifecycle/updates'
import { SectionShell } from './SectionShell'

const linkIcons: Record<AboutLinkKey, IconComponent> = {
  privacy: LockIcon,
  rules: UsersIcon,
  license: FileTextIcon
}

export function AboutSection({ version }: { version: string }) {
  const { t } = useTranslation(['settings', 'common', 'groups'])
  const { theme } = useTheme()
  const c = theme.colors
  const updates = useUpdateView(t, updateViewOptions)

  const openUrl = (url: string) => {
    bridgeApi.openExternalUrl(url).catch((error: unknown) => {
      console.error('Failed to open external url', error)
    })
  }

  return (
    <SectionShell title={t('settings:sections.about')}>
      <div className='flex flex-col gap-4'>
        <MenuGroup>
          <MenuItem
            isLast={!updatesSupported()}
            iconSize={36}
            icon={<img src={logo} alt='' aria-hidden className='h-9 w-9 rounded-md object-cover' />}
            label='Bitdrop'
            value={`v${version}`}
          />
          {updatesSupported() ? (
            <MenuItem
              isLast
              iconSize={36}
              icon={<RotateCwIcon size={19} color={c.colorTextSecondary} />}
              label={updates.rowLabel}
              subtitle={updates.rowSubtitle}
              disabled={updates.rowBusy}
              onPress={updates.onRowPress}
            />
          ) : null}
        </MenuGroup>

        {aboutLinkGroups.map((group) => (
          <MenuGroup key={group[0].key}>
            {group.map(({ key, labelKey, url }, index) => {
              const Icon = linkIcons[key]
              return (
                <MenuItem
                  key={key}
                  icon={<Icon size={19} color={c.colorTextSecondary} />}
                  label={t(labelKey)}
                  trailing={<ArrowUpRightIcon size={14} color={c.colorTextMuted} />}
                  onPress={() => openUrl(url)}
                  isLast={index === group.length - 1}
                />
              )
            })}
          </MenuGroup>
        ))}
      </div>

      <p className='m-0 mt-4 text-center text-[12px] text-text-muted'>
        © {new Date().getFullYear()} Bitdrop
      </p>
    </SectionShell>
  )
}
