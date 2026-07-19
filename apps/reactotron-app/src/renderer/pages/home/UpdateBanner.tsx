import React, { useEffect, useState } from "react"
import { shell } from "electron"
import styled, { css, keyframes } from "styled-components"
import { MdSystemUpdateAlt, MdOpenInNew, MdCheckCircle, MdSync, MdErrorOutline } from "react-icons/md"

import { APP_VERSION, RELEASES_URL, LATEST_RELEASE_API } from "../../version"

const ACCENT = "#4f8cff"

// Slides the gradient across twice its own width so the loop is seamless.
const runGradient = keyframes`
  from { background-position: 0% 50%; }
  to { background-position: 200% 50%; }
`

// The "border" is a gradient-filled frame with the banner sitting inside it,
// inset by 1px — CSS can't animate a border colour through a gradient directly.
// Only an available update animates; otherwise it's a plain static line.
const BannerFrame = styled.div<{ $actionable: boolean }>`
  margin-bottom: 16px;
  padding: 1px;
  border-radius: 10px;
  background: ${(p) =>
    p.$actionable
      ? `linear-gradient(90deg, ${ACCENT}, #7ee787, #f778ba, ${ACCENT}, #7ee787, #f778ba)`
      : p.theme.chromeLine};
  background-size: 200% 100%;

  ${(p) =>
    p.$actionable &&
    css`
      animation: ${runGradient} 4s linear infinite;
    `}

  /* Respect users who ask the OS for less motion. */
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

// The banner is always rendered so the current version is visible at a glance;
// it only becomes interactive when there is actually something to download.
const Banner = styled.div<{ $actionable: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  /* 1px less than the frame so the gradient reads as an even hairline border. */
  border-radius: 9px;
  background: ${(p) => p.theme.backgroundLighter};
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
    <BannerFrame $actionable={actionable}>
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
    </BannerFrame>
  )
}

export default UpdateBanner
