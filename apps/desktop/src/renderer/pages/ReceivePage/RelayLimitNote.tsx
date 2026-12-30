import { NATIVE_RELAY_MAX_LABEL } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { TryDirectConnection } from './TryDirectConnection'

export function RelayLimitNote({ canReconnect }: { canReconnect: boolean }) {
  const { t } = useTranslation(['receive'])

  return (
    <div className='flex min-h-11 items-center gap-1.5 border-t border-border-primary pl-2 pr-2'>
      <TryDirectConnection canReconnect={canReconnect} />
      <p className='m-0 min-w-0 flex-1 truncate text-[13px] text-text-muted'>
        {t('receive:relayLimit.free', { limit: NATIVE_RELAY_MAX_LABEL })}
      </p>
    </div>
  )
}
