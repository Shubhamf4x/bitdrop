import {
  DownloadIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SendIcon,
  SlidersHorizontalIcon,
  UsersIcon
} from '@bitdrop/components/icons'
import { useTransferStore, useUnreadGroups } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import logoMarkOnLight from '../../../../../../assets/bitdrop-logo-dark.png'
import logoMarkOnDark from '../../../../../../assets/bitdrop-logo.png'
import { Button, ListItem, ThemeType, useTheme } from '@bitdrop/components'
import { openSettingsPanel } from '../Settings'

export type TransferTab = 'send' | 'receive' | 'groups'

export function Sidebar({
  collapsed,
  activeTab,
  onSelect,
  onToggleCollapsed
}: {
  collapsed: boolean
  activeTab: TransferTab
  onSelect: (tab: TransferTab) => void
  onToggleCollapsed: () => void
}) {
  const { t } = useTranslation(['common', 'groups'])
  const { themeType } = useTheme()
  const role = useTransferStore((s) => s.role)
  const unreadGroups = useUnreadGroups()
  const logoMark = themeType === ThemeType.Light ? logoMarkOnLight : logoMarkOnDark
  const toggleLabel = collapsed
    ? t('common:labels.expandSidebar')
    : t('common:labels.collapseSidebar')

  return (
    <aside
      className={`relative flex h-screen shrink-0 flex-col glass glass-side pb-[30px] transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[74px]' : 'w-[244px]'
      }`}
    >
      <div className='h-11 shrink-0' style={{ WebkitAppRegion: 'drag' }} />

      <div
        className={`flex shrink-0 items-center ${
          collapsed ? 'justify-center px-3' : 'justify-between gap-2.5 px-4'
        }`}
      >
        {!collapsed && (
          <img src={logoMark} alt='Bitdrop' className='h-6 w-auto shrink-0 object-contain' />
        )}
        {collapsed ? (
          <ListItem
            icon={<PanelLeftOpenIcon size={17} />}
            label={toggleLabel}
            tooltip={toggleLabel}
            collapsed
            onClick={onToggleCollapsed}
          />
        ) : (
          <Button
            variant='ghost'
            iconOnly
            size='sm'
            aria-label={toggleLabel}
            tooltip={toggleLabel}
            tooltipSide='bottom'
            onClick={onToggleCollapsed}
            icon={<PanelLeftCloseIcon size={17} />}
          />
        )}
      </div>

      {collapsed && <div className='mx-3 mt-3 border-t border-border-primary' />}

      <nav
        className={`flex flex-col gap-1 px-3 ${collapsed ? 'items-center pt-3' : 'pt-8'}`}
        aria-label={t('common:labels.transferMode')}
      >
        <ListItem
          icon={<SendIcon size={18} />}
          label={t('common:labels.send')}
          tooltip={t('common:labels.send')}
          collapsed={collapsed}
          active={activeTab === 'send'}
          showDot={role === 'sender'}
          onClick={() => onSelect('send')}
        />
        <ListItem
          icon={<DownloadIcon size={18} />}
          label={t('common:labels.receive')}
          tooltip={t('common:labels.receive')}
          collapsed={collapsed}
          active={activeTab === 'receive'}
          showDot={role === 'receiver'}
          onClick={() => onSelect('receive')}
        />
        <ListItem
          icon={<UsersIcon size={18} />}
          label={t('groups:title')}
          tooltip={t('groups:title')}
          collapsed={collapsed}
          active={activeTab === 'groups'}
          showDot={unreadGroups}
          onClick={() => onSelect('groups')}
        />
      </nav>

      <div className='flex-1' />

      <div className={`flex flex-col gap-1 px-3 ${collapsed ? 'items-center' : ''}`}>
        <ListItem
          icon={<SlidersHorizontalIcon size={18} />}
          label={t('common:labels.settings')}
          tooltip={t('common:labels.settings')}
          collapsed={collapsed}
          onClick={() => openSettingsPanel()}
        />
      </div>
    </aside>
  )
}
