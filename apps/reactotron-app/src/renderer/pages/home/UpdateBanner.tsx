import React, { useEffect, useState } from "react"
import { shell } from "electron"
import styled from "styled-components"
import { MdSystemUpdateAlt, MdOpenInNew } from "react-icons/md"

import { APP_VERSION, RELEASES_URL, LATEST_RELEASE_API } from "../../version"

const ACCENT = "#4f8cff"

const Banner = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  margin-bottom: 16px;
  border: 1px solid ${ACCENT};
  border-radius: 10px;
  background: ${(p) => p.theme.backgroundLighter};
  color: ${(p) => p.theme.foreground};
  cursor: pointer;

  &:hover {
    opacity: 0.9;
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
const IconWrap = styled.div`
  display: flex;
  color: ${ACCENT};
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

// Checks GitHub for a newer release once on mount. Renders nothing unless an
// update is actually available — a failed/offline check or an up-to-date app
// stays silent rather than adding noise to the Home tab.
function UpdateBanner() {
  const [latest, setLatest] = useState<string | null>(null)
  const [url, setUrl] = useState(RELEASES_URL)

  useEffect(() => {
    let cancelled = false

    const check = async () => {
      try {
        const res = await fetch(LATEST_RELEASE_API, {
          headers: { Accept: "application/vnd.github+json" },
        })
        if (!res.ok) return
        const data = await res.json()
        // Tags are published as "v1.5" — strip the prefix before comparing.
        const tag = String(data?.tag_name ?? "").replace(/^v/i, "")
        if (!tag || cancelled) return
        if (isNewerVersion(tag, APP_VERSION)) {
          setLatest(tag)
          if (data?.html_url) setUrl(data.html_url)
        }
      } catch {
        // Offline / rate-limited / API change — stay quiet.
      }
    }

    check()
    return () => {
      cancelled = true
    }
  }, [])

  if (!latest) return null

  return (
    <Banner onClick={() => shell.openExternal(url)}>
      <IconWrap>
        <MdSystemUpdateAlt size={24} />
      </IconWrap>
      <Text>
        Update available — v{latest}
        <Sub>You&apos;re on v{APP_VERSION}. Click to open the releases page.</Sub>
      </Text>
      <IconWrap>
        <MdOpenInNew size={18} />
      </IconWrap>
    </Banner>
  )
}

export default UpdateBanner
