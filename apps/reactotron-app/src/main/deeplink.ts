import { execFile } from "child_process"
import fs from "fs"
import os from "os"
import path from "path"
import { ipcMain } from "electron"
import { spawnAdb } from "./utils"
import {
  parseAdbDevices,
  selectAndroidTarget,
  buildAmStartArgs,
  interpretAmStartOutput,
} from "./androidDeeplink"

// A GUI-launched macOS app inherits only /usr/bin:/bin:/usr/sbin:/sbin on PATH,
// so a bare execFile("npx") fails with ENOENT even when Node is installed. Search
// PATH first, then the common Node install locations.
const NPX_FALLBACK_DIRS = [
  "/opt/homebrew/bin",
  "/usr/local/bin",
  path.join(os.homedir(), ".nvm", "current", "bin"),
  path.join(os.homedir(), ".volta", "bin"),
  "/usr/bin",
]

const NPX_NAMES = process.platform === "win32" ? ["npx.cmd", "npx.CMD", "npx"] : ["npx"]

let cachedNpx: string | null = null

function resolveNpx(): string | null {
  if (cachedNpx) return cachedNpx
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean)
  for (const dir of [...pathDirs, ...NPX_FALLBACK_DIRS]) {
    for (const name of NPX_NAMES) {
      const candidate = path.join(dir, name)
      try {
        fs.accessSync(candidate, fs.constants.X_OK)
        cachedNpx = candidate
        return candidate
      } catch {
        // keep looking
      }
    }
  }
  return null
}

export type DeepLinkPlatform = "android" | "ios"

export interface DeepLinkOpenRequest {
  url: string
  platform: DeepLinkPlatform
}

export interface DeepLinkOpenResult {
  ok: boolean
  output: string
}

// Run an adb command through the resolved binary and collect its combined
// output. adb exits 0 even for in-band failures (e.g. `am start` "Error:"), so
// callers interpret `output`; `spawnError` is set only when adb itself can't be
// launched (ENOENT — SDK not found).
const runAdb = (args: string[]): Promise<{ output: string; spawnError?: string }> =>
  new Promise((resolve) => {
    let output = ""
    let settled = false
    const done = (spawnError?: string) => {
      if (settled) return
      settled = true
      resolve({ output: output.trim(), spawnError })
    }
    const proc = spawnAdb(args)
    proc.on("error", (err) => done(err.message))
    proc.stdout.setEncoding("utf8")
    proc.stdout.on("data", (d) => {
      output += d.toString()
    })
    proc.stderr.setEncoding("utf8")
    proc.stderr.on("data", (d) => {
      output += d.toString()
    })
    proc.on("close", () => done())
  })

// Opens an Android deep link over adb directly rather than via uri-scheme. This
// reuses the same adb resolver as the device buttons (uri-scheme only finds a
// bare `adb` on the GUI's minimal PATH, which usually misses the Android SDK) and
// targets a specific serial with `-s` (uri-scheme passes none, so a connected
// phone alongside an emulator is ambiguous).
const openAndroidDeepLink = async (url: string): Promise<DeepLinkOpenResult> => {
  const list = await runAdb(["devices"])
  if (list.spawnError) {
    return {
      ok: false,
      output: `adb could not be launched (${list.spawnError}). Install the Android SDK platform-tools or add adb to PATH.`,
    }
  }

  const target = selectAndroidTarget(parseAdbDevices(list.output))
  if (!target.serial) {
    return { ok: false, output: target.error || "No Android target available." }
  }

  const start = await runAdb(buildAmStartArgs(target.serial, url))
  if (start.spawnError) {
    return {
      ok: false,
      output: `adb could not be launched (${start.spawnError}).`,
    }
  }

  const result = interpretAmStartOutput(start.output)
  return {
    ok: result.ok,
    output: result.ok
      ? `Opened on ${target.serial}.\n${result.message}`
      : `Could not open on ${target.serial}. Is the app installed and the scheme registered?\n${result.message}`,
  }
}

// Registers the "deeplink-open" IPC handler powering the Deep Link tab. Runs
// `npx uri-scheme open <url> --android|--ios`. The url is passed as a discrete
// argv element (never interpolated into a shell string), so there is no shell
// injection surface. Errors are returned as a result, never thrown across IPC.
export const setupDeepLinkIPCCommands = () => {
  ipcMain.handle(
    "deeplink-open",
    async (_event, req: DeepLinkOpenRequest): Promise<DeepLinkOpenResult> => {
      const { url, platform } = req || ({} as DeepLinkOpenRequest)

      if (!url || typeof url !== "string") {
        return { ok: false, output: "A URL is required." }
      }
      if (platform !== "android" && platform !== "ios") {
        return { ok: false, output: `Unknown platform: ${platform}` }
      }
      // Guard against an unresolved template placeholder reaching the CLI.
      if (url.includes("{screenName}")) {
        return { ok: false, output: "Screen name is empty — fill it in before sending." }
      }

      // Android goes straight through adb (see openAndroidDeepLink) so it works on
      // a connected device, not just wherever uri-scheme's bare `adb` resolves.
      if (platform === "android") {
        return openAndroidDeepLink(url)
      }

      const bin = resolveNpx()
      if (!bin) {
        return { ok: false, output: "npx not found (Node.js is required on PATH)." }
      }

      // Only iOS reaches here (Android returned above). uri-scheme's --ios path
      // drives simctl against the booted simulator.
      const flag = "--ios"

      // npx's shebang is `#!/usr/bin/env node`, which resolves `node` off PATH.
      // A GUI-launched app has a minimal PATH (/usr/bin:/bin:…) without Node's
      // dir, so npx would run but die with "env: node: no such file or directory".
      // Prepend npx's own dir (node lives beside it) plus the known Node install
      // dirs so the shebang can find node. Also carries adb/xcrun through PATH.
      const binDir = path.dirname(bin)
      const childPath = [binDir, ...NPX_FALLBACK_DIRS, process.env.PATH]
        .filter(Boolean)
        .join(path.delimiter)

      return new Promise((resolve) => {
        execFile(
          bin,
          // `@latest` makes npx re-check the registry each run and pull a newer
          // uri-scheme if one was published, instead of reusing the first cached
          // version forever. Needs network; falls back to cache when offline.
          ["--yes", "uri-scheme@latest", "open", url, flag],
          { shell: process.platform === "win32", timeout: 60000, env: { ...process.env, PATH: childPath } },
          (err, stdout, stderr) => {
            const output = [stdout?.toString(), stderr?.toString()].filter(Boolean).join("\n").trim()
            if (err) {
              resolve({ ok: false, output: output || err.message })
            } else {
              resolve({ ok: true, output: output || `Opened on ${platform}.` })
            }
          },
        )
      })
    },
  )
}
