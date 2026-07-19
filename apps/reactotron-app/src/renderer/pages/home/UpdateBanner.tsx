import React, { useEffect, useState } from "react"
import { shell } from "electron"
import styled from "styled-components"
import confetti from "canvas-confetti"
import { MdSystemUpdateAlt, MdOpenInNew, MdCheckCircle, MdSync, MdErrorOutline } from "react-icons/md"

import { APP_VERSION, RELEASES_URL, LATEST_RELEASE_API } from "../../version"

const ACCENT = "#4f8cff"

// How long the celebration runs before it stops burning CPU. A debugger that
// animates forever in the background is worse than no confetti at all.
const CELEBRATION_DURATION_MS = 4000

// Fires bursts from both lower corners until the duration elapses. canvas-confetti
// manages its own fixed, pointer-events:none canvas, so the app stays usable and
// nothing needs to be rendered into the tree. Returns a cancel function.
function celebrate(): () => void {
  const end = Date.now() + CELEBRATION_DURATION_MS
  let frame = 0

  const tick = () => {
    if (Date.now() > end) return
    confetti({ particleCount: 4, angle: 60, spread: 60, origin: { x: 0, y: 0.9 }, startVelocity: 45 })
    confetti({ particleCount: 4, angle: 120, spread: 60, origin: { x: 1, y: 0.9 }, startVelocity: 45 })
    frame = requestAnimationFrame(tick)
  }
  tick()

  return () => {
    cancelAnimationFrame(frame)
    confetti.reset()
  }
}

// The banner is always rendered so the current version is visible at a glance;
// it only becomes interactive when there is actually something to download.
const Banner = styled.div<{ $actionable: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  margin-bottom: 16px;
  border-radius: 10px;
  background: ${(p) => p.theme.backgroundLighter};
  border: 1px solid ${(p) => (p.$actionable ? ACCENT : p.theme.chromeLine)};
  color: ${(p) => (p.$actionable ? p.theme.foreground : p.theme.foregroundDark)};
  cursor: ${(p) => (p.$actionable ? "pointer" : "default")};
  opacity: ${(p) => (p.$actionable ? 1 : 0.75)};

  &:hover {
    opacity: ${(p) => (p.$actionable ? 0.9 : 0.75)};
  }
`
const Text = styled.div`
  flex: 1;
  font-size: 14px;
`
const Sub = styled.div`
  font-size: 12px;
  color: ${(p) => p.theme.foregroundDark};
  margin-top: 2px;
`
const IconWrap = styled.div<{ $actionable: boolean }>`
  display: flex;
  color: ${(p) => (p.$actionable ? ACCENT : p.theme.foregroundDark)};
`

// Compares dotted numeric versions ("1.6" > "1.5"). Non-numeric parts are
// treated as 0 so a malformed tag can never claim to be newer.
export function isNewerVersion(latest: string, current: string): boolean {
  const a = latest.split(".").map((n) => parseInt(n, 10) || 0)
  const b = current.split(".").map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x > y) return true
    if (x < y) return false
  }
  return false
}

type Status = "checking" | "current" | "outdated" | "error"

function UpdateBanner() {
  const [status, setStatus] = useState<Status>("checking")
  const [latest, setLatest] = useState<string | null>(null)
  const [url, setUrl] = useState(RELEASES_URL)

  useEffect(() => {
    let cancelled = false

    const check = async () => {
      try {
        const res = await fetch(LATEST_RELEASE_API, {
          headers: { Accept: "application/vnd.github+json" },
        })
        if (cancelled) return
        // A 404 is normal right after the latest release is deleted; treat any
        // non-OK response as "couldn't check" rather than pretending we're current.
        if (!res.ok) return setStatus("error")

        const data = await res.json()
        if (cancelled) return
        // Tags are published as "v1.6" — strip the prefix before comparing.
        const tag = String(data?.tag_name ?? "").replace(/^v/i, "")
        if (!tag) return setStatus("error")

        if (isNewerVersion(tag, APP_VERSION)) {
          setLatest(tag)
          if (data?.html_url) setUrl(data.html_url)
          setStatus("outdated")
        } else {
          setStatus("current")
        }
      } catch {
        if (!cancelled) setStatus("error")
      }
    }

    check()
    return () => {
      cancelled = true
    }
  }, [])

  const actionable = status === "outdated"

  // Celebrate a new release once, and stop immediately if the user navigates away.
  useEffect(() => {
    if (status !== "outdated") return undefined
    return celebrate()
  }, [status])

  const { Icon, title, sub } = {
    checking: {
      Icon: MdSync,
      title: "Checking for updates…",
      sub: `You're on v${APP_VERSION}.`,
    },
    current: {
      Icon: MdCheckCircle,
      title: `Up to date — v${APP_VERSION}`,
      sub: "You're running the latest release.",
    },
    outdated: {
      Icon: MdSystemUpdateAlt,
      title: `Update available — v${latest}`,
      sub: `You're on v${APP_VERSION}. Click to open the releases page.`,
    },
    error: {
      Icon: MdErrorOutline,
      title: `Couldn't check for updates — v${APP_VERSION}`,
      sub: "Offline, or GitHub was unreachable.",
    },
  }[status]

  return (
    <Banner
      $actionable={actionable}
      onClick={actionable ? () => shell.openExternal(url) : undefined}
    >
      <IconWrap $actionable={actionable}>
        <Icon size={24} />
      </IconWrap>
      <Text>
        {title}
        <Sub>{sub}</Sub>
      </Text>
      {actionable && (
        <IconWrap $actionable>
          <MdOpenInNew size={18} />
        </IconWrap>
      )}
    </Banner>
  )
}

export default UpdateBanner
