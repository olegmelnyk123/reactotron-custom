import React, { useContext, useEffect } from "react"
import {
  ReactotronContext,
  ContentView,
  StateContext,
  Header,
  EmptyState,
} from "reactotron-core-ui"
import { CommandType } from "reactotron-core-contract"
import {
  MdStorage,
  MdNotificationsNone,
  MdImportExport,
  MdRefresh,
  MdUnfoldLess,
  MdKeyboardArrowRight,
  MdKeyboardArrowDown,
} from "react-icons/md"
import styled from "styled-components"

const Container = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`

const StoresContainer = styled.div`
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
`

const StoreBlock = styled.div`
  border-bottom: 1px solid ${(props) => props.theme.line};
`

const StoreHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 20px;
  cursor: pointer;
  color: ${(props) => props.theme.tag};
  user-select: none;

  &:hover {
    background-color: ${(props) => props.theme.backgroundLighter};
  }
`

// Small dot next to an expanded store to signal it is streaming live.
const LiveDot = styled.div`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #2ecc71;
  box-shadow: 0 0 4px #2ecc71;
`

const StoreBody = styled.div`
  padding: 0 20px 15px 40px;
  word-break: break-all;
  user-select: text;
`

// The subscription stream reports each live path's current value. Build a
// path -> value lookup from the newest state.values.change command.
function getLiveValues(commands: any[]): Record<string, any> {
  const changeCommand = commands.find((c) => c.type === CommandType.StateValuesChange)
  const changes = changeCommand?.payload?.changes || []
  return changes.reduce((acc: Record<string, any>, c: { path: string; value: any }) => {
    acc[c.path] = c.value
    return acc
  }, {})
}

function StateBrowser() {
  const { commands, sendCommand } = useContext(ReactotronContext)
  const { stores, requestStores, subscriptions, addSubscription, removeSubscription, clearSubscriptions } =
    useContext(StateContext)

  // Pull a fresh static snapshot of all stores whenever we enter this tab.
  useEffect(() => {
    requestStores()
  }, [requestStores])

  // Only stream live values while this tab is mounted: (re)subscribe the toggled
  // stores on enter / when the set changes, and pause (empty paths) on leave so
  // the app stops serializing on every mutation once you navigate away.
  useEffect(() => {
    sendCommand("state.values.subscribe", { paths: subscriptions })
    return () => {
      sendCommand("state.values.subscribe", { paths: [] })
    }
  }, [sendCommand, subscriptions])

  const liveValues = getLiveValues(commands)
  const storeNames = Object.keys(stores || {}).sort()

  // Expanded is the same thing as subscribed: opening a store streams it live,
  // closing it pauses that stream (and stops the app serializing it).
  const toggleExpanded = (name: string) => {
    if (subscriptions.indexOf(name) > -1) removeSubscription(name)
    else addSubscription(name)
  }

  return (
    <Container>
      <Header
        isDraggable
        tabs={[
          {
            text: "Stores",
            icon: MdStorage,
            isActive: true,
            // eslint-disable-next-line @typescript-eslint/no-empty-function
            onClick: () => {},
          },
          {
            text: "Subscriptions",
            icon: MdNotificationsNone,
            isActive: false,
            onClick: () => {
              window.location.hash = "#/state/subscriptions"
            },
          },
          {
            text: "Snapshots",
            icon: MdImportExport,
            isActive: false,
            onClick: () => {
              window.location.hash = "#/state/snapshots"
            },
          },
        ]}
        actions={[
          {
            tip: "Refresh",
            icon: MdRefresh,
            onClick: () => {
              requestStores()
            },
          },
          {
            tip: "Collapse all",
            icon: MdUnfoldLess,
            onClick: () => {
              clearSubscriptions()
            },
          },
        ]}
      />
      <StoresContainer>
        {storeNames.length === 0 ? (
          <EmptyState icon={MdStorage} title="No Stores">
            Waiting for the app to report its stores. Make sure Reactotron is connected, then press
            Refresh.
          </EmptyState>
        ) : (
          storeNames.map((name) => {
            const isExpanded = subscriptions.indexOf(name) > -1
            // Once expanded the store streams live; show the streamed value if it
            // has arrived yet, otherwise the static snapshot until the first change.
            const raw = isExpanded && name in liveValues ? liveValues[name] : stores[name]
            const value = typeof raw === "object" ? { value: raw } : raw

            return (
              <StoreBlock key={`store-${name}`}>
                <StoreHeader onClick={() => toggleExpanded(name)}>
                  {isExpanded ? (
                    <MdKeyboardArrowDown size={20} />
                  ) : (
                    <MdKeyboardArrowRight size={20} />
                  )}
                  {name}
                  {isExpanded && <LiveDot />}
                </StoreHeader>
                {isExpanded && (
                  <StoreBody>
                    <ContentView value={value} />
                  </StoreBody>
                )}
              </StoreBlock>
            )
          })
        )}
      </StoresContainer>
    </Container>
  )
}

export default StateBrowser
