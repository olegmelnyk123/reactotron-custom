import React, { useContext, useEffect, useState } from "react"
import { ReactotronContext, CustomCommandsContext } from "reactotron-core-ui"
import {
  MdReorder,
  MdAssignment,
  MdLiveHelp,
  MdWarning,
  MdOutlineMobileFriendly,
  MdMobiledataOff,
  MdLanguage,
  MdStorage,
  MdInsights,
  MdNotificationsActive,
  MdToggleOn,
  MdToggleOff,
  MdLink,
} from "react-icons/md"
import { FaMagic } from "react-icons/fa"
import styled from "styled-components"

import SideBarButton from "../SideBarButton"
import { reactotronLogo } from "../../images"
import { ServerStatus } from "../../contexts/Standalone/useStandalone"

interface SideBarContainerProps {
  $isOpen: boolean
}
const SideBarContainer = styled.div.attrs(() => ({}))<SideBarContainerProps>`
  display: flex;
  flex-direction: column;
  padding-top: 25px;
  background-color: ${(props) => props.theme.backgroundSubtleDark};
  border-right: 1px solid ${(props) => props.theme.chromeLine};
  width: 115px;
  transition: margin 0.2s ease-out;
  margin-left: ${(props) => (props.$isOpen ? 0 : -115)}px;
`

const Spacer = styled.div`
  flex: 1;
`

// Row that puts the Analytics nav button and its debug toggle side by side.
const AnalyticsRow = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 2px;
`

// Compact analytics_debug toggle sitting next to the Analytics icon. The switch
// is rotated 90° so it reads vertically (on = top, off = bottom).
const DebugToggle = styled.div<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  font-size: 9px;
  color: ${(props) => (props.$active ? "#2ecc71" : props.theme.foregroundDark)};

  svg {
    transform: rotate(-90deg);
  }

  &:hover {
    opacity: 0.8;
  }
`

function SideBar({ isOpen, serverStatus }: { isOpen: boolean; serverStatus: ServerStatus }) {
  // analytics_debug on/off state drives the sidebar toggle below. The app
  // persists analytics_debug to AsyncStorage; Reactotron reports each write as an
  // asyncStorage.mutation. commands are newest-first, so the first matching
  // mutation is the latest value. Cached in state (not derived live from
  // `commands`) so clearing the log elsewhere doesn't erase it.
  const { commands } = useContext(ReactotronContext)
  const { sendCustomCommand } = useContext(CustomCommandsContext)
  const [analyticsActive, setAnalyticsActive] = useState(false)
  useEffect(() => {
    const latestDebug = commands.find(
      (c) =>
        c.type === "asyncStorage.mutation" &&
        (c.payload as any)?.action === "setItem" &&
        (c.payload as any)?.data?.key === "analytics_debug",
    )
    if (latestDebug) {
      setAnalyticsActive(String((latestDebug.payload as any)?.data?.value) === "true")
    }
  }, [commands])
  // Fire the app's registered custom command to flip analytics_debug — identical
  // to pressing it on the Custom Commands page. The app persists the new value to
  // AsyncStorage, which flows back as an asyncStorage.mutation and updates the
  // dot / toggle state above.
  const toggleAnalyticsDebug = () => {
    sendCustomCommand?.("Toggle analytics_debug", {})
  }

  let serverIcon = MdMobiledataOff
  let iconColor
  let serverText = "Stopped"
  if (serverStatus === "started") {
    serverIcon = MdOutlineMobileFriendly
    serverText = "Running"
  }
  if (serverStatus === "portUnavailable") {
    serverIcon = MdWarning
    iconColor = "yellow"
    serverText = "Port 9090 unavailable"
  }

  const retryConnection = () => {
    if (serverStatus === "portUnavailable") {
      // TODO: Reconnect more elegantly than forcing a reload
      window.location.reload()
    }
  }

  return (
    <SideBarContainer $isOpen={isOpen}>
      <SideBarButton image={reactotronLogo} path="/" text="Home" hideTopBar />
      <SideBarButton icon={MdReorder} path="/timeline" text="Timeline" />
      <SideBarButton
        icon={MdAssignment}
        path="/state/stores"
        matchPath="/state"
        text="State"
      />
      <SideBarButton icon={MdLanguage} path="/loggers/network" text="Network" />
      <SideBarButton icon={MdStorage} path="/loggers/mobx" text="MobX Actions" />
      <AnalyticsRow>
        <SideBarButton icon={MdInsights} path="/loggers/analytics" text="Analytics" />
        <DebugToggle
          $active={analyticsActive}
          onClick={toggleAnalyticsDebug}
          title="Toggle GA analytics_debug logging"
        >
          {analyticsActive ? <MdToggleOn size={26} /> : <MdToggleOff size={26} />}
          {analyticsActive ? "ON" : "OFF"}
        </DebugToggle>
      </AnalyticsRow>
      <SideBarButton icon={MdNotificationsActive} path="/tools/fcm" text="FCM" />
      <SideBarButton icon={MdLink} path="/tools/deeplink" text="Deep Link" />
      <SideBarButton icon={FaMagic} path="/customCommands" text="Custom Commands" iconSize={25} />

      <Spacer />

      <SideBarButton
        icon={serverIcon}
        path="#"
        onPress={retryConnection}
        text={serverText}
        iconColor={iconColor}
      />

      <SideBarButton icon={MdLiveHelp} path="/help" text="Help" hideTopBar />
    </SideBarContainer>
  )
}

export default SideBar
