import { execFile } from "child_process"
import fs from "fs"
import path from "path"
import { type BrowserWindow, dialog, ipcMain } from "electron"
import { parseRunningSimulatorApps } from "./iosRunningApps"

// xcrun lives in /usr/bin, which IS on a GUI app's minimal PATH — unlike adb or
// npx, so no resolution dance is needed here. Using the absolute path anyway
// keeps this immune to a mangled PATH.
const XCRUN = "/usr/bin/xcrun"

export interface IosSimulator {
  udid: string
  name: string
}

function simctl(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(XCRUN, ["simctl", ...args], { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr?.toString().trim() || err.message))
      resolve(stdout.toString().trim())
    })
  })
}

// `simctl list devices booted --json` groups devices by runtime; flatten to a
// simple list. Returns [] on any failure (e.g. no Xcode) rather than throwing,
// so the Home tab just shows "no simulators" instead of breaking.
async function bootedSimulators(): Promise<IosSimulator[]> {
  try {
    const raw = await simctl(["list", "devices", "booted", "--json"])
    const parsed = JSON.parse(raw)
    const byRuntime: Record<string, any[]> = parsed?.devices ?? {}
    return Object.values(byRuntime)
      .flat()
      .filter((d: any) => d && d.udid)
      .map((d: any) => ({ udid: d.udid, name: d.name ?? d.udid }))
  } catch {
    return []
  }
}

// Guards the destructive wipe: only ever delete inside a real CoreSimulator data
// container. If simctl hands back anything unexpected we refuse rather than
// recursively removing an arbitrary path.
function isSimulatorDataContainer(containerPath: string): boolean {
  return (
    path.isAbsolute(containerPath) &&
    containerPath.includes("/CoreSimulator/Devices/") &&
    fs.existsSync(containerPath)
  )
}

export const setupIosDeviceIPCCommands = (mainWindow: BrowserWindow) => {
  const pushDeviceList = async () => {
    const devices = await bootedSimulators()
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send("ios-device-list", devices)
  }

  ipcMain.on("get-ios-device-list", () => {
    pushDeviceList()
  })

  // Lists running third-party apps; the simulator can't report which one is on screen.
  ipcMain.handle(
    "ios-get-running-apps",
    async (_event, udid: string): Promise<{ ok: boolean; apps: string[]; output: string }> => {
      if (!udid) return { ok: false, apps: [], output: "No simulator selected." }
      try {
        const apps = parseRunningSimulatorApps(await simctl(["spawn", udid, "launchctl", "list"]))
        if (apps.length === 0) {
          return { ok: false, apps, output: "No running non-Apple app found on this simulator. Open your app first." }
        }
        return {
          ok: true,
          apps,
          output: apps.length === 1 ? `Running app: ${apps[0]}` : `${apps.length} apps are running. Pick one.`,
        }
      } catch (error) {
        return { ok: false, apps: [], output: `Could not list running apps: ${(error as Error).message}` }
      }
    }
  )

  // Terminate + launch is the closest simctl equivalent of RN's "Reload": it
  // restarts the process, which re-pulls the JS bundle from Metro.
  ipcMain.on("ios-restart-app", async (_event, udid: string, bundleId: string) => {
    if (!udid || !bundleId) return
    try {
      // Terminating an app that isn't running exits non-zero; that's fine, the
      // launch below is what matters.
      await simctl(["terminate", udid, bundleId]).catch(() => undefined)
      await simctl(["launch", udid, bundleId])
      mainWindow.webContents.send("ios-action-result", { ok: true, output: "App restarted." })
    } catch (error) {
      mainWindow.webContents.send("ios-action-result", { ok: false, output: String(error) })
    }
  })

  // Wipes the app's data container, then relaunches so the app comes back in a
  // first-install state. Destructive, so it asks first.
  ipcMain.on("ios-clear-app-storage", async (_event, udid: string, bundleId: string) => {
    if (!udid || !bundleId) return

    const { response } = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      buttons: ["Cancel", "Erase data"],
      defaultId: 0,
      cancelId: 0,
      title: "Clear app storage",
      message: `Erase all data for ${bundleId}?`,
      detail:
        "This permanently deletes the app's data container on this simulator " +
        "(AsyncStorage, caches, keychain-backed files). The app will be relaunched.",
    })
    if (response !== 1) return

    try {
      const container = await simctl(["get_app_container", udid, bundleId, "data"])
      if (!isSimulatorDataContainer(container)) {
        throw new Error(`Unexpected container path: ${container}`)
      }

      for (const entry of fs.readdirSync(container)) {
        fs.rmSync(path.join(container, entry), { recursive: true, force: true })
      }

      await simctl(["terminate", udid, bundleId]).catch(() => undefined)
      await simctl(["launch", udid, bundleId])
      mainWindow.webContents.send("ios-action-result", {
        ok: true,
        output: "App storage cleared and app relaunched.",
      })
    } catch (error) {
      mainWindow.webContents.send("ios-action-result", {
        ok: false,
        output: `Could not clear storage: ${error}. Is the app installed on this simulator?`,
      })
    }
  })
}
