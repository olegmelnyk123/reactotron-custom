import childProcess from "child_process"
import fs from "fs"
import os from "os"
import path from "path"
import { type BrowserWindow, dialog, ipcMain } from "electron"
import { parseForegroundPackage } from "./androidForeground"

// A GUI-launched macOS app inherits only /usr/bin:/bin:/usr/sbin:/sbin, which
// never contains the Android SDK. A bare spawn("adb") therefore fails with
// ENOENT in the packaged app — and because the device-list handler only reads
// stdout, that surfaces as "No Android devices connected via USB" even with a
// phone plugged in. Resolve adb to an absolute path instead.
const ADB_NAME = process.platform === "win32" ? "adb.exe" : "adb"

function adbSearchDirs(): string[] {
  const home = os.homedir()
  const sdkRoots = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(home, "Library", "Android", "sdk"), // macOS default
    path.join(home, "Android", "Sdk"), // Linux default
    path.join(process.env.LOCALAPPDATA || "", "Android", "Sdk"), // Windows default
  ].filter(Boolean) as string[]

  return [
    ...(process.env.PATH || "").split(path.delimiter).filter(Boolean),
    ...sdkRoots.map((root) => path.join(root, "platform-tools")),
    "/opt/homebrew/bin",
    "/usr/local/bin",
  ]
}

let cachedAdb: string | null = null

// Absolute path to adb, or the bare name as a last resort so behaviour matches
// the previous implementation rather than hard-failing. Only a hit is cached, so
// installing the SDK later works without restarting the app.
// Exported so the Deep Link handler resolves adb the same way as the device
// buttons instead of relying on uri-scheme's bare `adb` lookup.
export function resolveAdb(): string {
  if (cachedAdb) return cachedAdb
  for (const dir of adbSearchDirs()) {
    const candidate = path.join(dir, ADB_NAME)
    try {
      fs.accessSync(candidate, fs.constants.X_OK)
      cachedAdb = candidate
      return candidate
    } catch {
      // keep looking
    }
  }
  return ADB_NAME
}

// Every adb invocation goes through here so they all share the resolved binary.
// `shell: false` is safe now that the path is absolute, and it avoids the shell
// mangling arguments such as the quoted "RR" reload keystrokes.
export function spawnAdb(args: string[]) {
  return childProcess.spawn(resolveAdb(), args)
}

// Runs adb to completion and resolves with stdout+stderr; never rejects.
function runAdbCapture(args: string[]): Promise<string> {
  return new Promise((resolve) => {
    let output = ""
    const proc = spawnAdb(args)
    proc.stdout.setEncoding("utf8")
    proc.stdout.on("data", (data) => {
      output += data.toString()
    })
    proc.stderr.setEncoding("utf8")
    proc.stderr.on("data", (data) => {
      output += data.toString()
    })
    proc.on("error", (error) => resolve(`${output}${error}`))
    proc.on("close", () => resolve(output))
  })
}

// This function sets up numerous IPC commands for communicating with android devices.
// It also watches for android devices being plugged in and unplugged.
//
export const setupAndroidDeviceIPCCommands = (mainWindow: BrowserWindow) => {
  // Allows the main renderer to communicate with the main process and get a list of connected android devices.
  ipcMain.on("get-device-list", () => {
    console.log("Getting Android device list")
    const devicesProcess = spawnAdb(["devices"])
    devicesProcess.stdout.setEncoding("utf8")
    devicesProcess.stdout.on("data", (data) => {
      data = data.toString()
      console.log("Got adb device list", data)
      mainWindow.webContents.send("device-list", data)
    })
  })

  // Creates a reverse tunnel to an android device for reactotron and metro.
  ipcMain.on("reverse-tunnel-device", (_event, deviceId, reactotronPort, metroPort) => {
    console.log("Reverse Tunneling Android device", deviceId, reactotronPort, metroPort)

    // First do the reverse tunnel for reactotron:
    const reactotronReverseProcess = spawnAdb(["-s", deviceId, "reverse", `tcp:${reactotronPort}`, `tcp:${reactotronPort}`])
    reactotronReverseProcess.stdout.setEncoding("utf8")
    reactotronReverseProcess.stdout.on("data", () => {
      console.log(`Reverse Tunneling To Reactotron Port ${reactotronPort} Complete.`)
    })

    // Now do the reverse tunnel for react native:
    const metroReverseProcess = spawnAdb(["-s", deviceId, "reverse", `tcp:${metroPort}`, `tcp:${metroPort}`])
    metroReverseProcess.stdout.setEncoding("utf8")
    metroReverseProcess.stdout.on("data", () => {
      console.log(`Reverse Tunneling To Metro Port ${metroPort} Complete.`)
    })
  })

  // Reloads the app on the android device
  ipcMain.on("reload-app", (_event, arg) => {
    console.log("Reloading App on device", arg)
    const reloadAppProcess = spawnAdb(["-s", arg, "shell", "input", "text", "RR"])
    reloadAppProcess.stdout.setEncoding("utf8")
    reloadAppProcess.stdout.on("data", (data) => {
      data = data.toString()
      console.log("Reloading App Complete", data)
    })
  })

  // Reloads the app on the android device
  ipcMain.on("shake-device", (_event, arg) => {
    console.log("Showing react-native debug menu", arg)
    const shakeDeviceProcess = spawnAdb(["-s", arg, "shell", "input", "keyevent", "82"])
    shakeDeviceProcess.stdout.setEncoding("utf8")
    shakeDeviceProcess.stdout.on("data", (data) => {
      data = data.toString()
      console.log("Shaking Device Complete", data)
    })
  })

  // Wipes the app's data on the device (`pm clear`), which also force-stops it.
  // Destructive, so it asks first — it sits next to Reload/Shake and a mis-click
  // would otherwise silently erase a logged-in session.
  ipcMain.on("clear-app-storage-android", async (_event, deviceId: string, pkg: string) => {
    if (!deviceId || !pkg) return

    const { response } = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      buttons: ["Cancel", "Erase data"],
      defaultId: 0,
      cancelId: 0,
      title: "Clear app storage",
      message: `Erase all data for ${pkg}?`,
      detail:
        "Runs `adb shell pm clear` on this device. It permanently deletes the app's " +
        "data (AsyncStorage, databases, caches, login state) and force-stops the app.",
    })
    if (response !== 1) return

    const clearProcess = spawnAdb(["-s", deviceId, "shell", "pm", "clear", pkg])
    let output = ""
    clearProcess.stdout.setEncoding("utf8")
    clearProcess.stdout.on("data", (data) => {
      output += data.toString()
    })
    clearProcess.stderr.setEncoding("utf8")
    clearProcess.stderr.on("data", (data) => {
      output += data.toString()
    })
    clearProcess.on("close", () => {
      // pm clear prints "Success" on success; anything else means the package
      // isn't installed on this device or adb refused.
      const ok = /success/i.test(output)
      mainWindow.webContents.send("android-action-result", {
        ok,
        output: ok
          ? `Cleared data for ${pkg}.`
          : `Could not clear ${pkg}: ${output.trim() || "unknown error"}. Is it installed on this device?`,
      })
    })
  })

  // Reads the foreground app's package so the renderer can fill the package field.
  ipcMain.handle(
    "get-foreground-package-android",
    async (_event, deviceId: string): Promise<{ ok: boolean; pkg?: string; output: string }> => {
      if (!deviceId) return { ok: false, output: "No device selected." }
      const activities = await runAdbCapture(["-s", deviceId, "shell", "dumpsys", "activity", "activities"])
      let pkg = parseForegroundPackage(activities)
      if (!pkg) {
        const windows = await runAdbCapture(["-s", deviceId, "shell", "dumpsys", "window"])
        pkg = parseForegroundPackage(windows)
      }
      return pkg
        ? { ok: true, pkg, output: `Foreground app on ${deviceId}: ${pkg}` }
        : { ok: false, output: `No foreground app found on ${deviceId}. Is the device unlocked with an app open?` }
    }
  )

  // Now we need to start watching for android devices being plugged and unplugged
  const trackDevicesProcess = spawnAdb(["track-devices"])
  trackDevicesProcess.on("error", (error) => {
    dialog.showMessageBox({
      title: "Android communication problem",
      type: "warning",
      message: "Error occurred running adb track-devices.\n" + error,
    })
  })
  trackDevicesProcess.stdout.setEncoding("utf8")
  trackDevicesProcess.stdout.on("data", (data) => {
    data = data.toString()
    console.log("Got adb track-devices output: ", data)
    ipcMain.emit("get-device-list")
  })
  trackDevicesProcess.stderr.setEncoding("utf8")
  trackDevicesProcess.stderr.on("data", (data) => {
    console.log(data)
  })
  trackDevicesProcess.on("close", (code) => {
    // Warn the user if the process closes.
    switch (code) {
      case 0:
        dialog.showMessageBox({
          title: "Closing adb track-devices",
          type: "info",
          message: "End process.\r\n",
        })
        break
    }
  })
}
