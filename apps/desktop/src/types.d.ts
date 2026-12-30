declare module 'hyperswarm'
declare module 'hypercore-crypto'
declare module 'b4a'
declare module 'pear-runtime'
declare module 'which-runtime'
declare module 'paparam'

declare var Bare: any

declare module '*.png' {
  const value: any
  export default value
}

declare module '*.mp4' {
  const value: string
  export default value
}

declare module '*.svg' {
  const value: string
  export default value
}

declare module 'react' {
  interface CSSProperties {
    WebkitAppRegion?: 'drag' | 'no-drag'
  }
}

declare global {
  interface PickedFile {
    path: string
    name: string
    size: number
    relativePath?: string
  }

  type DownloadFileRequest = import('@bitdrop/core').DownloadFileRequest
  type DownloadFilesReply = import('@bitdrop/core').DownloadFilesReply
  type DisconnectReply = import('@bitdrop/core').DisconnectReply
  type HostReply = import('@bitdrop/core').HostReply
  type JoinReply = import('@bitdrop/core').JoinReply
  type RendererTransferEvent = import('@bitdrop/core').RendererTransferEvent
  type ShareFilesReply = import('@bitdrop/core').ShareFilesReply
  type TransferWorkerClient = import('@bitdrop/core').WorkerClient
  type TransferMethod = import('@bitdrop/core').TransferMethod
  type TransferMethodArgs<T extends TransferMethod> = TransferWorkerClient[T] extends (
    ...args: infer Args
  ) => Promise<any>
    ? Args
    : never
  type TransferMethodReturn<T extends TransferMethod> = TransferWorkerClient[T] extends (
    ...args: any[]
  ) => infer Result
    ? Result
    : never

  type PickMode = 'files' | 'folders' | 'combined'

  type ShareExtensionState = 'enabled' | 'disabled' | 'unknown'

  interface SystemTrayLabels {
    open: string
    quit: string
    tooltip: string
  }

  interface Bridge {
    pkg: () => { version: string }
    platform: NodeJS.Platform
    startP2P: () => Promise<boolean>
    disconnectP2P: () => Promise<boolean>
    invokeTransfer: <T extends TransferMethod>(
      method: T,
      ...args: TransferMethodArgs<T>
    ) => TransferMethodReturn<T>
    onTransferEvent: (cb: (message: RendererTransferEvent) => void) => () => void
    pickFiles: (mode?: PickMode) => Promise<PickedFile[] | null>
    pickDirectory: () => Promise<string | null>
    pickSaveFile: (defaultName: string) => Promise<PickedFile | null>
    getPathForFile: (file: File) => string
    getDownloadFolder: () => Promise<string | null>
    getSystemTrayEnabled: () => Promise<boolean>
    setSystemTrayEnabled: (enabled: boolean) => Promise<boolean>
    setSystemTrayLabels: (labels: SystemTrayLabels) => Promise<void>
    chooseDownloadFolder: () => Promise<string | null>
    appRestart: () => Promise<unknown>
    onDeepLink: (cb: (url: string) => void) => () => void
    onExternalFiles: (cb: (files: PickedFile[]) => void) => () => void
    externalFilesReady: () => Promise<PickedFile[]>
    shareExtensionState: () => Promise<ShareExtensionState>
    openShareSettings: () => Promise<void>
    fetchUpdateManifest: () => Promise<unknown>
    downloadUpdate: (version: string) => Promise<'ready' | 'external'>
    installUpdate: () => Promise<void>
    showInFolder: (filePath: string) => Promise<void>
    openFile: (filePath: string) => Promise<string>
    openExternalUrl: (url: string) => Promise<void>
    setThemePreference: (preference: string) => Promise<void>
    requestCameraAccess: () => Promise<boolean>
    clipboardReadText: () => Promise<string>
  }

  interface Window {
    bridge: Bridge
  }
}

export {}
