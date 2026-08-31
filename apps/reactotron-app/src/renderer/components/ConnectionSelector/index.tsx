import React, { useEffect, useMemo, useState } from "react"
import styled from "styled-components"
import { MdCheckCircle as Checkmark } from "react-icons/md"

import {
  getIcon,
  getPlatformName,
  getPlatformDetails,
  getConnectionName,
} from "../../util/connectionHelpers"
import { Connection, STALE_CONNECTION_MAX_AGE_MS } from "../../contexts/Standalone/useStandalone"
import { formatCountdown } from "./formatCountdown"

const Outer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 0 0 auto;
  margin-right: 20px;
`

// Fixed-height slot so connected (no timer) and disconnected (timer) items stay
// vertically aligned in the row.
const Countdown = styled.div<{ $warn: boolean }>`
  height: 12px;
  line-height: 12px;
  margin-bottom: 3px;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: ${(props) => (props.$warn ? "#e8a838" : props.theme.foregroundDark)};
`

const Container = styled.div`
  display: flex;
  flex-direction: row;
  cursor: pointer;
  align-items: center;
`

// Live remaining time before the 5-minute stale sweep drops a disconnected
// connection. Ticks once a second, and only while disconnected. Returns null for
// a connected (or timestamp-less) connection so no countdown is shown.
function useEvictionRemaining(connection: Connection): number | null {
  const active = !connection.connected && connection.disconnectedAt != null
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!active) return undefined
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])

  if (!active) return null
  return Math.max(0, STALE_CONNECTION_MAX_AGE_MS - (now - (connection.disconnectedAt as number)))
}

const IconContainer = styled.div`
  position: relative;
`

const CheckmarkContainer = styled.div`
  position: absolute;
  bottom: -3px;
  right: -3px;
  color: green;
`

const InfoContainer = styled.div`
  margin-left: 10px;
`

interface ConnectionSelectorProps {
  selectedConnection: Connection | null
  connection: Connection
  onClick: () => void
}

export default function ConnectionSelector({
  selectedConnection,
  connection,
  onClick,
}: ConnectionSelectorProps) {
  const isSelected = selectedConnection && selectedConnection.clientId === connection.clientId
  const remaining = useEvictionRemaining(connection)

  const [ConnectionIcon, platformName, platformDetails, connectionName] = useMemo(() => {
    return [
      getIcon(connection),
      getPlatformName(connection),
      getPlatformDetails(connection),
      getConnectionName(connection),
    ]
  }, [connection])

  return (
    <Outer>
      <Countdown
        $warn={remaining != null && remaining < 60_000}
        title={remaining != null ? "Removed from the list when this reaches 0:00" : undefined}
      >
        {remaining != null ? `⏱ ${formatCountdown(remaining)}` : ""}
      </Countdown>
      <Container onClick={onClick}>
        <IconContainer>
          <ConnectionIcon size={32} />
          {isSelected && (
            <CheckmarkContainer>
              <Checkmark />
            </CheckmarkContainer>
          )}
        </IconContainer>
        <InfoContainer>
          <div>{connectionName}</div>
          <div>
            {platformName} {platformDetails}
          </div>
        </InfoContainer>
      </Container>
    </Outer>
  )
}
