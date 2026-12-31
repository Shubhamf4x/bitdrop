import { app } from 'electron'
import squirrelStartup from 'electron-squirrel-startup'
import path from 'path'
import { fileURLToPath } from 'url'
import { enqueueExternalPaths, extractFilePaths, readShareManifest } from './externalFiles.js'
import { registerIpcHandlers } from './ipc.js'
import { cliArgs, createDesktopRuntime } from './runtime.js'
import { updateSendToShortcut } from './sendToShortcut.js'
import { SystemTrayController } from './systemTray.js'
import { createUpdater } from './updater.js'
import { sendToAllWindows, showOrCreateMainWindow } from './window.js'

if (squirrelStartup) {
  updateSendToShortcut(process.argv[1])
  app.quit()
} else {
  if (!app.isPackaged && process.platform === 'darwin' && app.dock) {
    const __dirname = path.dirname(fileURLToPath(import.meta.url))
    app.dock.setIcon(path.join(__dirname, '..', '..', 'build', 'icon.png'))
  }

  const runtime = createDesktopRuntime({ broadcast: sendToAllWindows })

  if (app.isPackaged) app.setAsDefaultProtocolClient(runtime.metadata.protocol)

  const lock = runtime.allowMultipleInstances ? true : app.requestSingleInstanceLock()

  if (!lock) {
    app.quit()
  } else {
    const appPath = app.getAppPath()

    const revealWindow = () => {
      if (!app.isReady()) return
      showOrCreateMainWindow(() => systemTray.shouldHideOnClose()).catch((err) => {
        console.error('Failed to show window:', err)
      })
    }

    const systemTray = new SystemTrayController({
      open: revealWindow,
      quit: () => app.quit()
    })
    const updater = createUpdater({ beforeInstall: () => systemTray.beginQuit() })
    registerIpcHandlers(runtime, systemTray, updater)
    app.on('before-quit', () => systemTray.beginQuit())

    const takeFileArgs = (args: string[]) => {
      enqueueExternalPaths(extractFilePaths(args, runtime.metadata.protocol, appPath))
    }

    const takeDeepLink = (url: string) => {
      const shared = readShareManifest(url)
      if (shared.length === 0) {
        runtime.forwardDeepLink(url)
        return
      }
      enqueueExternalPaths(shared)
    }

    const takeDeepLinkArg = (args: string[]) => {
      const prefix = `${runtime.metadata.protocol}://`
      const url = args.find((arg) => arg.toLowerCase().startsWith(prefix))
      if (url) takeDeepLink(url)
    }

    app.on('open-file', (evt, filePath) => {
      evt.preventDefault()
      enqueueExternalPaths([filePath])
      revealWindow()
    })

    app.on('open-url', (evt, url) => {
      evt.preventDefault()
      takeDeepLink(url)
      revealWindow()
    })

    app.on('second-instance', (_evt, args) => {
      takeDeepLinkArg(args)
      takeFileArgs(args.slice(1))
      revealWindow()
    })

    app.on('activate', revealWindow)

    app.whenReady().then(async () => {
      await systemTray.initialize()
      takeDeepLinkArg(cliArgs)
      takeFileArgs(cliArgs)
      showOrCreateMainWindow(() => systemTray.shouldHideOnClose()).catch((err) => {
        console.error('Failed to create window:', err)
        app.quit()
      })
    })

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin' && !systemTray.isActive()) {
        app.quit()
      }
    })
  }
}
