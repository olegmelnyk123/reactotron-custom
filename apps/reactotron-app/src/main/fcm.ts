import { execFile } from "child_process"
import fs from "fs"
import os from "os"
import path from "path"
import { ipcMain } from "electron"

// Common gcloud SDK install dirs that a GUI-launched macOS app won't have on
// PATH (it gets only /usr/bin:/bin:/usr/sbin:/sbin). The SDK installer adds
// ~/google-cloud-sdk/bin to the shell rc, not a system path — so bare
// execFile("gcloud") fails with ENOENT even though gcloud is installed.
const GCLOUD_FALLBACK_DIRS = [
  path.join(os.homedir(), "google-cloud-sdk", "bin"),
  "/opt/homebrew/bin",
  "/opt/homebrew/share/google-cloud-sdk/bin",
  "/usr/local/bin",
  "/usr/local/share/google/google-cloud-sdk/bin",
  "/opt/google-cloud-sdk/bin",
  "/snap/bin",
]

const GCLOUD_NAMES =
  process.platform === "win32" ? ["gcloud.cmd", "gcloud.CMD", "gcloud"] : ["gcloud"]

let cachedGcloud: string | null = null

// Resolves the gcloud binary to an absolute path so it is found regardless of
// how the app was launched. Searches PATH dirs first, then the known SDK
// locations. Only a positive result is cached, so installing gcloud and hitting
// Recheck works without restarting the app.
function resolveGcloud(): string | null {
  if (cachedGcloud) return cachedGcloud
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean)
  for (const dir of [...pathDirs, ...GCLOUD_FALLBACK_DIRS]) {
    for (const name of GCLOUD_NAMES) {
      const candidate = path.join(dir, name)
      try {
        fs.accessSync(candidate, fs.constants.X_OK)
        cachedGcloud = candidate
        return candidate
      } catch {
        // keep looking
      }
    }
  }
  return null
}

// Pulls a short-lived OAuth token from the developer's local gcloud Application
// Default Credentials. Mirrors the standalone POC's `gcloud auth
// application-default print-access-token`. The token never reaches the renderer.
function getAccessToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const bin = resolveGcloud()
    if (!bin) return reject(new Error("gcloud CLI not found (ENOENT)"))
    execFile(
      bin,
      ["auth", "application-default", "print-access-token"],
      { shell: process.platform === "win32" },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr?.toString().trim() || err.message))
        resolve(stdout.toString().trim())
      },
    )
  })
}

export interface FcmSendRequest {
  projectId: string
  message: unknown
}

export interface FcmSendResult {
  ok: boolean
  status: number
  body: unknown
}

export interface FcmStatus {
  // gcloud CLI is installed and on PATH.
  gcloud: boolean
  // Application Default Credentials resolve to a usable access token.
  authed: boolean
  error?: string
}

// Guarantees a message targets exactly one device token — never a broadcast.
// FCM v1 messages:send accepts token | topic | condition; topic/condition fan
// out to many devices (a campaign). This rejects those so this tool can only
// ever reach the single token the developer pasted. Returns an error string, or
// null when the message is a safe single-token send.
export function rejectBroadcast(message: any): string | null {
  if (!message || typeof message !== "object") return "message must be an object"
  if (message.topic) {
    return "Refusing to send: 'topic' is a broadcast target. Only a single device token is allowed."
  }
  if (message.condition) {
    return "Refusing to send: 'condition' is a broadcast target. Only a single device token is allowed."
  }
  if (typeof message.token !== "string" || message.token.trim() === "") {
    return "A single device 'token' (string) is required."
  }
  return null
}

function hasGcloud(): boolean {
  return resolveGcloud() !== null
}

// Registers the "fcm-send" IPC handler. The renderer invokes it with a project
// id and a fully-built FCM v1 `message` object; this proxies the call to the
// FCM v1 REST API using the local gcloud access token and returns the parsed
// response. Errors are returned as a result, never thrown across IPC.
export const setupFcmIPCCommands = () => {
  ipcMain.handle("fcm-send", async (_event, req: FcmSendRequest): Promise<FcmSendResult> => {
    const { projectId, message } = req || ({} as FcmSendRequest)
    if (!projectId || !message) {
      return { ok: false, status: 0, body: { error: "projectId and message are required" } }
    }

    // Authoritative broadcast guard — the renderer also checks, but the main
    // process never trusts the payload.
    const broadcast = rejectBroadcast(message)
    if (broadcast) {
      return { ok: false, status: 0, body: { error: broadcast } }
    }

    try {
      const token = await getAccessToken()
      const url = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message }),
      })

      const text = await res.text()
      let body: unknown = text
      try {
        body = JSON.parse(text)
      } catch {
        // leave body as raw text
      }
      return { ok: res.ok, status: res.status, body }
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      return { ok: false, status: 0, body: { error } }
    }
  })

  // Probes the local environment so the FCM tab can show a setup status and
  // guide the developer when gcloud is missing or ADC is not logged in.
  ipcMain.handle("fcm-check", async (): Promise<FcmStatus> => {
    if (!hasGcloud()) return { gcloud: false, authed: false }
    try {
      await getAccessToken()
      return { gcloud: true, authed: true }
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      return { gcloud: true, authed: false, error }
    }
  })
}
