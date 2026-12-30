import { useTransferStore } from '../transfer/store'
import { isReceiveRelayLimited } from './relayLimit'

export function useReceiveRelayLimit(): boolean {
  return useTransferStore(isReceiveRelayLimited)
}
