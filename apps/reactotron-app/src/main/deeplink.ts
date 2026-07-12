import { execFile } from "child_process"
import fs from "fs"
import os from "os"
import path from "path"
import { ipcMain } from "electron"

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

      const bin = resolveNpx()
      if (!bin) {
        return { ok: false, output: "npx not found (Node.js is required on PATH)." }
      }

      const flag = platform === "android" ? "--android" : "--ios"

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
