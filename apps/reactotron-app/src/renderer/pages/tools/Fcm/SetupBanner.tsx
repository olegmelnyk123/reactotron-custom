import React, { useEffect, useState } from "react"
import { ipcRenderer, clipboard, shell } from "electron"
import styled from "styled-components"
import { MdCheckCircle, MdError, MdWarning, MdContentCopy, MdRefresh, MdOpenInNew } from "react-icons/md"

const OK = "#2ecc71"
const WARN = "#e8a838"
const ERR = "#ff5d5d"

interface FcmStatus {
  gcloud: boolean
  authed: boolean
  error?: string
}

// A fix step: human instructions, optionally a copyable shell command and/or a
// docs/console link.
export interface FixStep {
  title: string
  detail: string
  command?: string
  link?: { label: string; url: string }
}

// Maps a raw gcloud / FCM error string to an actionable fix. Used both for the
// setup probe and for send failures, so a bad send routes to the same guidance.
export function classifyError(raw: string): FixStep {
  const e = (raw || "").toLowerCase()

  // Binary-missing signatures only. NOT a bare "not found" — that collides with
  // the auth error "default credentials were not found".
  if (
    e.includes("enoent") ||
    e.includes("command not found") ||
    e.includes("gcloud: not found") ||
    e.includes("is not recognized")
  ) {
    return {
      title: "gcloud CLI not found",
      detail:
        "The Google Cloud CLI isn't installed or isn't on the PATH this app sees (on macOS, GUI apps don't inherit your shell PATH). Install it, then relaunch Reactotron.",
      link: { label: "Install gcloud", url: "https://cloud.google.com/sdk/docs/install" },
    }
  }
  if (
    e.includes("application-default") ||
    e.includes("could not automatically determine credentials") ||
    e.includes("reauth") ||
    e.includes("invalid_grant") ||
    e.includes("do not currently have active account")
  ) {
    return {
      title: "Not authenticated (ADC)",
      detail: "No Application Default Credentials. Log in once; the token is cached and reused.",
      command: "gcloud auth application-default login",
    }
  }
  if (e.includes("service_disabled") || e.includes("has not been used") || e.includes("it is disabled")) {
    return {
      title: "FCM API disabled",
      detail: "Enable the Firebase Cloud Messaging API on this Google Cloud project, then retry.",
      link: {
        label: "Enable FCM API",
        url: "https://console.cloud.google.com/apis/library/fcm.googleapis.com",
      },
    }
  }
  if (e.includes("permission_denied") || e.includes("caller does not have permission") || e.includes("403")) {
    return {
      title: "Missing permission",
      detail:
        "Your account can authenticate but lacks FCM send rights on this project. Ask an admin for the Firebase Cloud Messaging API Admin role (or cloudmessaging.messages.create).",
    }
  }
  if (
    e.includes("unregistered") ||
    e.includes("registration-token-not-registered") ||
    e.includes("invalid registration") ||
    e.includes("invalid-argument") ||
    e.includes("not a valid fcm")
  ) {
    return {
      title: "Bad device token",
      detail: "The device FCM token is invalid, expired, or for a different project. Grab a fresh token from the app.",
    }
  }
  return { title: "Send failed", detail: raw || "Unknown error." }
}

const Banner = styled.div<{ $tone: "ok" | "warn" | "err" }>`
  display: flex;
  flex-direction: column;
  gap: 10px;
  border: 1px solid
    ${(p) => (p.$tone === "ok" ? OK : p.$tone === "warn" ? WARN : ERR)};
  background: ${(p) => p.theme.backgroundLighter};
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 16px;
`
const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`
const StatusText = styled.div<{ $tone: "ok" | "warn" | "err" }>`
  font-weight: 600;
  color: ${(p) => (p.$tone === "ok" ? OK : p.$tone === "warn" ? WARN : ERR)};
`
const Detail = styled.div`
  font-size: 13px;
  color: ${(p) => p.theme.foregroundDark};
  line-height: 1.5;
`
const Cmd = styled.code`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: ${(p) => p.theme.backgroundDarker};
  border: 1px solid ${(p) => p.theme.chromeLine};
  border-radius: 6px;
  padding: 8px 10px;
  font-family: ui-monospace, Menlo, monospace;
  font-size: 12px;
  color: ${(p) => p.theme.foreground};
`
const IconBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: ${(p) => p.theme.backgroundHighlight};
  color: ${(p) => p.theme.foreground};
  border: 1px solid ${(p) => p.theme.chromeLine};
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 12px;
  cursor: pointer;
`

// Renders the fix step shared by the probe banner and send-error display.
export function FixStepView({ step }: { step: FixStep }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    if (!step.command) return
    clipboard.writeText(step.command)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <>
      <Detail>{step.detail}</Detail>
      {step.command && (
        <Cmd>
          <span>{step.command}</span>
          <IconBtn onClick={copy}>
            <MdContentCopy size={13} /> {copied ? "Copied" : "Copy"}
          </IconBtn>
        </Cmd>
      )}
      {step.link && (
        <IconBtn onClick={() => shell.openExternal(step.link!.url)}>
          <MdOpenInNew size={13} /> {step.link.label}
        </IconBtn>
      )}
    </>
  )
}

// Probes the environment on mount and shows ready / fix-needed guidance.
function SetupBanner() {
  const [status, setStatus] = useState<FcmStatus | "checking">("checking")

  const check = () => {
    setStatus("checking")
    ipcRenderer
      .invoke("fcm-check")
      .then((s: FcmStatus) => setStatus(s))
      .catch((e) => setStatus({ gcloud: true, authed: false, error: String(e) }))
  }
  useEffect(check, [])

  if (status === "checking") {
    return (
      <Banner $tone="warn">
        <Row>
          <MdWarning size={18} color={WARN} />
          <StatusText $tone="warn">Checking gcloud setup…</StatusText>
        </Row>
      </Banner>
    )
  }

  if (status.gcloud && status.authed) {
    return (
      <Banner $tone="ok">
        <Row>
          <MdCheckCircle size={18} color={OK} />
          <StatusText $tone="ok">Ready — gcloud authenticated</StatusText>
          <IconBtn onClick={check} style={{ marginLeft: "auto" }}>
            <MdRefresh size={13} /> Recheck
          </IconBtn>
        </Row>
      </Banner>
    )
  }

  const step = !status.gcloud
    ? classifyError("enoent")
    : classifyError(status.error || "application-default")

  return (
    <Banner $tone="err">
      <Row>
        <MdError size={18} color={ERR} />
        <StatusText $tone="err">Setup needed — {step.title}</StatusText>
        <IconBtn onClick={check} style={{ marginLeft: "auto" }}>
          <MdRefresh size={13} /> Recheck
        </IconBtn>
      </Row>
      <FixStepView step={step} />
    </Banner>
  )
}

export default SetupBanner
