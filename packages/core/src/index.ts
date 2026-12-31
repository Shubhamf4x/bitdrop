export { createTransferWorkerClient } from './client/worker-client'
export type { WorkerClient, TransferWorkerProcess } from './client/worker-client'

export { isPathSafe, isValidHexKey } from './worklet/transfer/utils'

export { API } from './worklet/rpc/protocol'
export type {
  CustomRelayInput,
  SetRelayConfigInput,
  TestCustomRelayReply,
  TransferRPC,
  TransferMethod,
  TransferRole,
  RendererTransferEvent,
  IncomingFileOffer,
  JoinReply,
  ShareFilesReply,
  DownloadFilesReply,
  DownloadFileRequest,
  ShareFileRequest,
  InviteResponseInput
} from './worklet/rpc/protocol'

export { TRANSFER_ERROR_CODES } from './worklet/rpc/events'
export type {
  ConnectReason,
  DownloadFailureReason,
  ConnectStage,
  TransferErrorCode
} from './worklet/rpc/events'
export { MAX_DISPLAY_NAME_LEN } from './worklet/peers/remembered-peer'
export { MAX_FILES_PER_TRANSFER, MAX_TEXT_CONTENT_LEN } from './worklet/transfer/control-validation'
export type { RememberedPeer } from './worklet/peers/remembered-peer'

export { extractGroupLink, isGroupLink } from './groupLink'
export {
  MAX_FILES_PER_POST,
  MAX_GROUPS,
  MAX_GROUP_NAME_LEN,
  MAX_MEMBER_NAME_LEN
} from './worklet/groups/types'
export type {
  GroupEvent,
  GroupFileFailure,
  GroupFileView,
  GroupMemberView,
  GroupShareFile,
  GroupShareReply,
  GroupView
} from './worklet/groups/types'
export { UPDATE_MANIFEST_URL, isReleaseVersion, releaseDownloadUrl } from './updates'
