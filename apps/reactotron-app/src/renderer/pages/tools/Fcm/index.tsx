import React, { useState } from "react"
import { ipcRenderer } from "electron"
import { Header } from "reactotron-core-ui"
import styled from "styled-components"

import SetupBanner, { classifyError, FixStepView, FixStep } from "./SetupBanner"

// Send-side accent / status colors. Kept local (the shared theme has no accent).
const ACCENT = "#4f8cff"
const OK = "#2ecc71"
const ERR = "#ff5d5d"

const DEFAULT_DATA = `{
  "deepLink": "",
  "navType": "deepLink"
}`

const STORAGE_KEYS = { projectId: "fcm.projectId", token: "fcm.token", data: "fcm.data" }

const load = (key: string, fallback: string) => {
  if (typeof window === "undefined" || !window.localStorage) return fallback
  return window.localStorage.getItem(key) ?? fallback
}
const save = (key: string, value: string) => {
  if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(key, value)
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
const fieldStyles = `
  width: 100%;
  border-radius: 8px;
  padding: 9px 10px;
  font: inherit;
`
const Input = styled.input`
  ${fieldStyles}
  background: ${(p) => p.theme.backgroundDarker};
  color: ${(p) => p.theme.foreground};
  border: 1px solid ${(p) => p.theme.chromeLine};
  &:focus {
    outline: none;
    border-color: ${ACCENT};
  }
`
const TextArea = styled.textarea`
  ${fieldStyles}
  background: ${(p) => p.theme.backgroundDarker};
  color: ${(p) => p.theme.foreground};
  border: 1px solid ${(p) => p.theme.chromeLine};
  font-family: ui-monospace, Menlo, monospace;
  &:focus {
    outline: none;
    border-color: ${ACCENT};
  }
`
const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
`
const Hint = styled.p`
  font-size: 11px;
  color: ${(p) => p.theme.foregroundDark};
  margin-top: 4px;
`
const ModeToggle = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
`
const ModeButton = styled.button<{ $active: boolean }>`
  flex: 1;
  background: ${(p) => (p.$active ? ACCENT : p.theme.backgroundHighlight)};
  color: ${(p) => (p.$active ? "#fff" : p.theme.foregroundDark)};
  border: 1px solid ${(p) => (p.$active ? ACCENT : p.theme.chromeLine)};
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
  font: inherit;
`
const Actions = styled.div`
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 6px 0 16px;
`
const Button = styled.button<{ $secondary?: boolean }>`
  background: ${(p) => (p.$secondary ? p.theme.backgroundHighlight : ACCENT)};
  color: #fff;
  border: 0;
  border-radius: 9px;
  padding: 12px 18px;
  font-weight: 600;
  cursor: pointer;
  font-size: 15px;
  &:active {
    transform: translateY(1px);
  }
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

type Mode = "form" | "raw"
type Status = "ok" | "err" | undefined

function Fcm() {
  const [mode, setMode] = useState<Mode>("form")
  const [projectId, setProjectId] = useState(() => load(STORAGE_KEYS.projectId, ""))
  const [token, setToken] = useState(() => load(STORAGE_KEYS.token, ""))
  const [title, setTitle] = useState("DeepLink Test")
  const [body, setBody] = useState("Test3")
  const [image, setImage] = useState("")
  const [dataJson, setDataJson] = useState(() => load(STORAGE_KEYS.data, DEFAULT_DATA))
  const [rawJson, setRawJson] = useState("")
  const [out, setOut] = useState("—")
  const [status, setStatus] = useState<Status>(undefined)
  const [fix, setFix] = useState<FixStep | null>(null)

  const onProjectId = (v: string) => {
    setProjectId(v)
    save(STORAGE_KEYS.projectId, v)
  }
  const onToken = (v: string) => {
    setToken(v)
    save(STORAGE_KEYS.token, v)
  }
  const onData = (v: string) => {
    setDataJson(v)
    save(STORAGE_KEYS.data, v)
  }

  const show = (text: string, s?: Status) => {
    setOut(text)
    setStatus(s)
  }

  // FCM requires `data` values be strings; keys are merged into message.data +
  // android.data + apns.payload, matching the standalone POC.
  const buildFormMessage = () => {
    const data = dataJson.trim() ? JSON.parse(dataJson.trim()) : {}
    const message: any = {
      notification: { image: image.trim(), title: title.trim(), body: body.trim() },
      android: { data: {} },
      apns: {
        headers: {},
        payload: {
          image: image.trim(),
          aps: { "mutable-content": 1, alert: { title: title.trim(), body: body.trim() } },
        },
      },
      token: token.trim(),
    }
    message.data = { ...data }
    Object.assign(message.android.data, data)
    Object.assign(message.apns.payload, data)
    return message
  }

  const buildRawMessage = () => {
    const raw = rawJson.trim()
    if (!raw) throw new Error("Raw JSON is empty")
    const parsed = JSON.parse(raw)
    const message = parsed.message ? parsed.message : parsed
    if (!message.token && token.trim()) message.token = token.trim()
    return message
  }

  const buildMessage = () => (mode === "raw" ? buildRawMessage() : buildFormMessage())

  const onPreview = () => {
    try {
      show(JSON.stringify({ message: buildMessage() }, null, 2))
    } catch (e: any) {
      show("Invalid JSON: " + e.message, "err")
    }
  }

  const onSend = async () => {
    let message: any
    try {
      message = buildMessage()
    } catch (e: any) {
      return show("Invalid JSON: " + e.message, "err")
    }
    // Single-token-only guard (mirrors the authoritative check in the main
    // process): never allow a topic/condition broadcast from this tool.
    if (message.topic || message.condition) {
      return show(
        "Refusing to send: 'topic'/'condition' is a broadcast target. Only a single device token is allowed.",
        "err",
      )
    }
    if (typeof message.token !== "string" || !message.token.trim()) {
      return show("A single device token is required (in token field or raw JSON).", "err")
    }
    show("Sending…")
    setFix(null)
    try {
      const result = await ipcRenderer.invoke("fcm-send", { projectId: projectId.trim(), message })
      const pretty =
        typeof result.body === "string" ? result.body : JSON.stringify(result.body, null, 2)
      show(pretty, result.ok ? "ok" : "err")
      setFix(result.ok ? null : classifyError(pretty))
    } catch (e) {
      show(String(e), "err")
      setFix(classifyError(String(e)))
    }
  }

  return (
    <Page>
      <Header title="FCM v1 Notification Sender" isDraggable />
      <Container>
      <Sub>Sends to a single device token. Auth via local gcloud ADC (handled in the main process).</Sub>

      <SetupBanner />

      <Card>
        <CardTitle>Target</CardTitle>
        <Label>Project ID</Label>
        <Input value={projectId} onChange={(e) => onProjectId(e.target.value)} />
        <Label>Device FCM token</Label>
        <TextArea rows={2} placeholder="paste device token" value={token} onChange={(e) => onToken(e.target.value)} />
        <Hint>Token field used in Form mode. In Raw mode include token inside the JSON.</Hint>
      </Card>

      <Card>
        <CardTitle>Mode</CardTitle>
        <ModeToggle>
          <ModeButton $active={mode === "form"} onClick={() => setMode("form")}>
            Form
          </ModeButton>
          <ModeButton $active={mode === "raw"} onClick={() => setMode("raw")}>
            Raw message JSON
          </ModeButton>
        </ModeToggle>

        {mode === "form" ? (
          <>
            <Row>
              <div>
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <Label>Body</Label>
                <Input value={body} onChange={(e) => setBody(e.target.value)} />
              </div>
            </Row>
            <Label>Image URL (optional)</Label>
            <Input value={image} onChange={(e) => setImage(e.target.value)} />
            <Label>Data (JSON) — flat string map</Label>
            <TextArea rows={8} value={dataJson} onChange={(e) => onData(e.target.value)} />
            <Hint>FCM requires data values be strings. Keys merged into message.data + android.data + apns.payload.</Hint>
          </>
        ) : (
          <>
            <Label>Raw message object — sent as-is to FCM v1</Label>
            <TextArea
              rows={20}
              placeholder='{"notification":{...},"data":{...},"token":"..."}'
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
            />
            <Hint>
              Paste only the inner message object (no outer {`{"message":...}`} wrapper). Must include token. Overrides
              form fields entirely.
            </Hint>
          </>
        )}
      </Card>

      <Actions>
        <Button onClick={onSend}>Send notification</Button>
        <Button $secondary onClick={onPreview}>
          Preview JSON
        </Button>
      </Actions>

      <Card>
        <CardTitle>Response</CardTitle>
        <Pre $status={status}>{out}</Pre>
        {fix && (
          <div style={{ marginTop: 12 }}>
            <FixStepView step={fix} />
          </div>
        )}
      </Card>
      </Container>
    </Page>
  )
}

export default Fcm
