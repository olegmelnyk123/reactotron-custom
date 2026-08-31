import React, { useState } from "react"
import { ipcRenderer } from "electron"
import { QRCodeSVG } from "qrcode.react"
import { Header } from "reactotron-core-ui"
import { FaTimes } from "react-icons/fa"
import styled from "styled-components"

// Accent / status colors kept local (shared theme has no accent), matching FCM.
const ACCENT = "#4f8cff"
const ANDROID = "#3ddc84"
const IOS = "#c7c7cc"
const OK = "#2ecc71"
const ERR = "#ff5d5d"

// The {screenName} token is replaced with the Screen name field before sending.
const SCREEN_TOKEN = "{screenName}"

const STORAGE_KEYS = {
  template: "deeplink.template",
  screenName: "deeplink.screenName",
  history: "deeplink.history",
}

// Keep the list short: this is a "fire the last few links again" affordance, not
// an archive. Oldest entries fall off the end.
const HISTORY_LIMIT = 10

interface HistoryEntry {
  screenName: string
  // The template the link was fired with, so clicking an entry restores both
  // inputs exactly as they were — not just the screen name against whatever
  // template happens to be in the box now. Optional: entries saved before this
  // field existed simply leave the current template alone.
  template?: string
  url: string
  at: number
}

const load = (key: string, fallback: string) => {
  if (typeof window === "undefined" || !window.localStorage) return fallback
  return window.localStorage.getItem(key) ?? fallback
}
const save = (key: string, value: string) => {
  if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(key, value)
}

// Tolerates absent/corrupt storage: a bad blob yields an empty list rather than
// throwing during render.
const loadHistory = (): HistoryEntry[] => {
  try {
    const raw = load(STORAGE_KEYS.history, "")
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.url === "string") : []
  } catch {
    return []
  }
}

const saveHistory = (entries: HistoryEntry[]) => {
  try {
    save(STORAGE_KEYS.history, JSON.stringify(entries))
  } catch {
    // history is a convenience; never break the tab over it
  }
}

const Page = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`
const Container = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  color: ${(p) => p.theme.foreground};
`
const Sub = styled.p`
  color: ${(p) => p.theme.foregroundDark};
  margin: 0 0 20px;
`
const Card = styled.div`
  background: ${(p) => p.theme.backgroundLighter};
  border: 1px solid ${(p) => p.theme.chromeLine};
  border-radius: 12px;
  padding: 18px;
  margin-bottom: 16px;
`
const CardTitle = styled.h2`
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${(p) => p.theme.foregroundDark};
  margin: 0 0 12px;
`
const Label = styled.label`
  display: block;
  font-size: 12px;
  color: ${(p) => p.theme.foregroundDark};
  margin: 10px 0 4px;
`
const Input = styled.input`
  width: 100%;
  border-radius: 8px;
  padding: 9px 10px;
  font: inherit;
  background: ${(p) => p.theme.backgroundDarker};
  color: ${(p) => p.theme.foreground};
  border: 1px solid ${(p) => p.theme.chromeLine};
  &:focus {
    outline: none;
    border-color: ${ACCENT};
  }
`
const Hint = styled.p`
  font-size: 11px;
  color: ${(p) => p.theme.foregroundDark};
  margin-top: 4px;
  word-break: break-all;
`
const Preview = styled.code`
  display: block;
  margin-top: 8px;
  font-size: 12px;
  color: ${(p) => p.theme.foreground};
  word-break: break-all;
`
const Actions = styled.div`
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 6px 0 16px;
`
const Button = styled.button<{ $color: string; $disabled?: boolean }>`
  background: ${(p) => p.$color};
  color: #10121a;
  border: 0;
  border-radius: 9px;
  padding: 12px 18px;
  font-weight: 700;
  cursor: ${(p) => (p.$disabled ? "not-allowed" : "pointer")};
  opacity: ${(p) => (p.$disabled ? 0.5 : 1)};
  font-size: 15px;
  &:active {
    transform: translateY(1px);
  }
`
const HistoryRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
  color: ${(p) => p.theme.foreground};

  &:hover {
    background: ${(p) => p.theme.backgroundDarker};
  }

  &:not(:last-child) {
    margin-bottom: 2px;
  }
`
const HistoryScreen = styled.div`
  flex: 0 0 30%;
  color: ${(p) => p.theme.tag};
  word-break: break-all;
`
const HistoryUrl = styled.div`
  flex: 1;
  font-size: 12px;
  color: ${(p) => p.theme.foregroundDark};
  word-break: break-all;
`
const HistoryRemove = styled.div`
  display: flex;
  align-items: center;
  padding: 2px;
  color: ${(p) => p.theme.foregroundDark};

  &:hover {
    color: ${ERR};
  }
`
const ClearHistory = styled.span`
  cursor: pointer;
  font-size: 12px;
  color: ${(p) => p.theme.tag};
`

// White plate behind the QR so it scans regardless of the app theme.
const QRPlate = styled.div`
  display: inline-flex;
  background: #fff;
  padding: 12px;
  border-radius: 10px;
`
const Pre = styled.pre<{ $status?: "ok" | "err" }>`
  background: ${(p) => p.theme.backgroundDarker};
  border: 1px solid
    ${(p) => (p.$status === "ok" ? OK : p.$status === "err" ? ERR : p.theme.chromeLine)};
  border-radius: 8px;
  padding: 12px;
  overflow: auto;
  max-height: 320px;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0;
`

type Status = "ok" | "err" | undefined
type Platform = "android" | "ios"

function DeepLink() {
  const [template, setTemplate] = useState(() => load(STORAGE_KEYS.template, ""))
  const [screenName, setScreenName] = useState(() => load(STORAGE_KEYS.screenName, ""))
  const [out, setOut] = useState("—")
  const [status, setStatus] = useState<Status>(undefined)
  const [busy, setBusy] = useState<Platform | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory)


  // Newest first, de-duplicated by resolved URL so re-firing the same link moves
  // it to the top instead of stacking copies.
  const rememberLink = (entry: HistoryEntry) => {
    setHistory((prev) => {
      const next = [entry, ...prev.filter((e) => e.url !== entry.url)].slice(0, HISTORY_LIMIT)
      saveHistory(next)
      return next
    })
  }

  const removeFromHistory = (url: string) => {
    setHistory((prev) => {
      const next = prev.filter((e) => e.url !== url)
      saveHistory(next)
      return next
    })
  }

  const clearHistory = () => {
    setHistory([])
    saveHistory([])
  }

  // Refill both inputs from a past link so it can be reviewed, edited, or
  // re-fired. Older entries carry no template, so that field is left as-is.
  const restoreFromHistory = (entry: HistoryEntry) => {
    if (entry.template) onTemplate(entry.template)
    onScreenName(entry.screenName)
    setOut("—")
    setStatus(undefined)
  }

  const onTemplate = (v: string) => {
    setTemplate(v)
    save(STORAGE_KEYS.template, v)
  }
  const onScreenName = (v: string) => {
    setScreenName(v)
    save(STORAGE_KEYS.screenName, v)
  }

  // Substitute the screen name into the template. Encode it so spaces / query
  // characters don't corrupt the URL.
  const buildUrl = () => {
    const encoded = encodeURIComponent(screenName.trim())
    return template.includes(SCREEN_TOKEN)
      ? template.split(SCREEN_TOKEN).join(encoded)
      : template.trim()
  }

  const resolvedUrl = buildUrl()
  const tokenUnresolved = resolvedUrl.includes(SCREEN_TOKEN)

  // A deep link must be an absolute URL with a scheme — https://… or a custom
  // scheme like myapp://…. `new URL` throws on bare input ("12345", "foo/bar"),
  // which is exactly what we want to reject before it reaches uri-scheme (and
  // before rendering a QR of garbage).
  const isValidUrl = (u: string) => {
    try {
      return !!new URL(u).protocol
    } catch {
      return false
    }
  }
  const urlValid = isValidUrl(resolvedUrl)
  const canSend = template.trim() !== "" && !tokenUnresolved && urlValid

  const open = async (platform: Platform) => {
    if (!template.trim()) {
      setOut("Enter a deep link template first.")
      setStatus("err")
      return
    }
    if (tokenUnresolved) {
      setOut(`Screen name is empty — fill it in to replace ${SCREEN_TOKEN}.`)
      setStatus("err")
      return
    }
    if (!urlValid) {
      setOut(
        `"${resolvedUrl}" is not a valid URL. Include a scheme, e.g. https://… or myapp://…`,
      )
      setStatus("err")
      return
    }
    setBusy(platform)
    setOut(`Opening on ${platform}…`)
    setStatus(undefined)
    // Record on fire rather than on success: a link that failed because no device
    // was attached is exactly the one you want to retry.
    rememberLink({
      screenName: screenName.trim(),
      template: template.trim(),
      url: resolvedUrl,
      at: Date.now(),
    })
    try {
      const result = await ipcRenderer.invoke("deeplink-open", { url: resolvedUrl, platform })
      setOut(result.output || "(no output)")
      setStatus(result.ok ? "ok" : "err")
    } catch (e) {
      setOut(String(e))
      setStatus("err")
    } finally {
      setBusy(null)
    }
  }

  return (
    <Page>
      <Header title="Deep Link" isDraggable />
      <Container>
        <Sub>
          Opens a deep link on a connected Android emulator/device (via <code>adb</code>) or a
          booted iOS simulator (via <code>npx uri-scheme</code> / simctl).
        </Sub>

        <Card>
          <CardTitle>Link</CardTitle>
          <Label>Deep link template</Label>
          <Input
            placeholder={`https://example.com/app?screenName=${SCREEN_TOKEN}&source=DP`}
            value={template}
            onChange={(e) => onTemplate(e.target.value)}
          />
          <Hint>
            Include <b>{SCREEN_TOKEN}</b> where the screen name goes. Saved between sessions.
          </Hint>

          <Label>Screen name</Label>
          <Input
            placeholder="home"
            value={screenName}
            onChange={(e) => onScreenName(e.target.value)}
          />

          {template.trim() !== "" && (
            <>
              <Label>Resolved URL</Label>
              <Preview>{resolvedUrl}</Preview>
              {!tokenUnresolved && !urlValid && (
                <Hint style={{ color: ERR }}>
                  Not a valid URL — include a scheme, e.g. <b>https://</b> or <b>myapp://</b>.
                </Hint>
              )}
            </>
          )}
        </Card>

        <Actions>
          <Button
            $color={ANDROID}
            $disabled={!canSend || busy !== null}
            disabled={!canSend || busy !== null}
            onClick={() => open("android")}
          >
            {busy === "android" ? "Opening…" : "Open on Android"}
          </Button>
          <Button
            $color={IOS}
            $disabled={!canSend || busy !== null}
            disabled={!canSend || busy !== null}
            onClick={() => open("ios")}
          >
            {busy === "ios" ? "Opening…" : "Open on iOS"}
          </Button>
        </Actions>

        {canSend && (
          <Card>
            <CardTitle>Scan on a physical device</CardTitle>
            <Sub>
              iOS simulators use simctl (desktop button); a real iPhone can&apos;t be driven that
              way. Scan this with the phone&apos;s camera to open the same deep link on-device.
            </Sub>
            <QRPlate>
              <QRCodeSVG value={resolvedUrl} size={180} level="M" />
            </QRPlate>
          </Card>
        )}

        {history.length > 0 && (
          <Card>
            <CardTitle>
              Recent{" "}
              <ClearHistory
                onClick={(e) => {
                  e.stopPropagation()
                  clearHistory()
                }}
              >
                — clear
              </ClearHistory>
            </CardTitle>
            {history.map((entry) => (
              <HistoryRow
                key={entry.url}
                onClick={() => restoreFromHistory(entry)}
                title="Click to fill the inputs with this link"
              >
                <HistoryScreen>{entry.screenName || "(no screen name)"}</HistoryScreen>
                <HistoryUrl>{entry.url}</HistoryUrl>
                <HistoryRemove
                  onClick={(e) => {
                    e.stopPropagation()
                    removeFromHistory(entry.url)
                  }}
                  title="Remove"
                >
                  <FaTimes size={14} />
                </HistoryRemove>
              </HistoryRow>
            ))}
          </Card>
        )}

        <Card>
          <CardTitle>Output</CardTitle>
          <Pre $status={status}>{out}</Pre>
        </Card>
      </Container>
    </Page>
  )
}

export default DeepLink
