import React, { useContext, useEffect, useMemo, useRef, useState } from "react"
import { clipboard } from "electron"
import fs from "fs"
import {
  Header,
  EmptyState,
  ReactotronContext,
  TimelineContext,
  timelineCommandResolver,
} from "reactotron-core-ui"
import { MdSearch, MdDeleteSweep, MdVerticalAlignBottom, MdSwapVert } from "react-icons/md"
import { FaTimes } from "react-icons/fa"
import type { IconType } from "react-icons"
import styled from "styled-components"

// Minimal shape we read off a timeline command — avoids a hard dependency on
// reactotron-core-contract from the app package.
export interface TimelineCommandLike {
  type: string
  messageId: number
  payload?: { name?: string; [key: string]: any }
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`

const List = styled.div`
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
`

const SearchContainer = styled.div`
  display: flex;
  align-items: center;
  padding-bottom: 10px;
  padding-top: 4px;
  padding-right: 10px;
`
const SearchLabel = styled.p`
  padding: 0 10px;
  font-size: 14px;
  color: ${(props) => props.theme.foregroundDark};
`
const SearchInput = styled.input`
  border-radius: 4px;
  padding: 10px;
  flex: 1;
  background-color: ${(props) => props.theme.backgroundSubtleDark};
  border: none;
  color: ${(props) => props.theme.foregroundDark};
  font-size: 14px;
`
const ClearSearch = styled.div`
  display: flex;
  align-items: center;
  cursor: pointer;
  padding-left: 10px;
  color: ${(props) => props.theme.foregroundDark};
`

const readFile = (path: string) =>
  new Promise<string>((resolve, reject) => {
    fs.readFile(path, "utf-8", (err, data) => {
      if (err || !data) reject(new Error("Something failed"))
      else resolve(data)
    })
  })

export interface LoggerTabProps {
  title: string
  icon: IconType
  emptyText: string
  // Picks the commands this tab shows out of the full timeline stream.
  filter: (command: TimelineCommandLike) => boolean
  titleNoWrap?: boolean
}

// Renders a single logger's commands using the exact same renderers the
// Timeline uses (network request/response views, display cards, etc.), scoped
// to one logger's stream, with timeline-style search and clear. Newest first.
function LoggerTab({ title, emptyText, icon, filter, titleNoWrap }: LoggerTabProps) {
  const { sendCommand, commands, clearCommands, openDispatchModal } =
    useContext(ReactotronContext)
  // Share the Timeline's order so every tab reads the same direction and the
  // Reverse Order toggle applies everywhere, not just the Timeline.
  const { isReversed, toggleReverse } = useContext(TimelineContext)
  const [search, setSearch] = useState("")
  const [autoScroll, setAutoScroll] = useState(true)
  const listRef = useRef<HTMLDivElement>(null)

  const dispatchAction = (action: any) => sendCommand("state.action.dispatch", { action })

  const rows = useMemo(() => {
    const mine = commands.filter(filter)
    const q = search.trim().toLowerCase()
    const matched = q
      ? mine.filter((c) => {
          try {
            return JSON.stringify(c.payload).toLowerCase().includes(q)
          } catch {
            return false
          }
        })
      : mine
    // `commands` is newest-first. Reversed means newest at the bottom (console
    // style), so flip it; otherwise leave newest at the top.
    return isReversed ? matched.slice().reverse() : matched
  }, [commands, filter, search, isReversed])

  // Follow whichever end is "newest" for the current order.
  useEffect(() => {
    if (!autoScroll || !listRef.current) return
    listRef.current.scrollTop = isReversed ? listRef.current.scrollHeight : 0
  }, [rows.length, autoScroll, isReversed])

  return (
    <Container>
      <Header
        title={title}
        isDraggable
        actions={[
          {
            tip: autoScroll ? "Auto-scroll: on" : "Auto-scroll: off",
            icon: (props: any) => (
              <MdVerticalAlignBottom {...props} color={autoScroll ? "#2ecc71" : undefined} />
            ),
            onClick: () => {
              setAutoScroll((prev) => !prev)
            },
          },
          {
            tip: isReversed ? "Newest last" : "Newest first",
            icon: MdSwapVert,
            onClick: () => {
              toggleReverse()
            },
          },
          {
            tip: "Clear",
            icon: MdDeleteSweep,
            onClick: () => {
              clearCommands()
            },
          },
        ]}
      />
      <SearchContainer>
        <SearchLabel>Search</SearchLabel>
        <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} />
        {search !== "" && (
          <ClearSearch onClick={() => setSearch("")}>
            <FaTimes size={24} />
          </ClearSearch>
        )}
        <SearchLabel>
          <MdSearch size={24} />
        </SearchLabel>
      </SearchContainer>
      {rows.length === 0 ? (
        <EmptyState icon={icon} title={emptyText} />
      ) : (
        <List ref={listRef}>
          {rows.map((command) => {
            const CommandComponent = timelineCommandResolver(command.type)
            if (!CommandComponent) return null
            return (
              <CommandComponent
                key={command.messageId}
                command={command}
                copyToClipboard={clipboard.writeText}
                readFile={readFile}
                sendCommand={sendCommand}
                dispatchAction={dispatchAction}
                openDispatchDialog={openDispatchModal}
                titleNoWrap={titleNoWrap}
                onOpen={() => setAutoScroll(false)}
              />
            )
          })}
        </List>
      )}
    </Container>
  )
}

export default LoggerTab
