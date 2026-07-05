import React, { useState, useContext, useReducer } from "react"
import { Header, EmptyState, CustomCommandsContext } from "reactotron-core-ui"
import type { CustomCommand } from "reactotron-core-ui"
import styled from "styled-components"
import { MdSearch, MdVisibility, MdVisibilityOff, MdListAlt } from "react-icons/md"
import { FaMagic } from "react-icons/fa"
import { produce } from "immer"

// Commands the user chose to hide from the main list. Persisted so the choice
// survives reloads. "Toggle analytics_debug" is hidden by default because it now
// lives as a dedicated toggle in the sidebar.
const HIDDEN_COMMANDS_KEY = "ReactotronHiddenCommands"
const DEFAULT_HIDDEN_COMMANDS = ["Toggle analytics_debug"]

function loadHiddenCommands(): string[] {
  try {
    const stored = localStorage.getItem(HIDDEN_COMMANDS_KEY)
    return stored ? JSON.parse(stored) : DEFAULT_HIDDEN_COMMANDS
  } catch {
    return DEFAULT_HIDDEN_COMMANDS
  }
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`

const CommandsContainer = styled.div`
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 20px 40px;
  padding-bottom: 0;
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

const ButtonContianer = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  margin-bottom: 24px;
  color: ${(props) => props.theme.foreground};
`
const CommandTitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
`
const Title = styled.div`
  font-size: 24px;
`
const HideButton = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  font-size: 13px;
  white-space: nowrap;
  color: ${(props) => props.theme.foregroundDark};

  &:hover {
    color: ${(props) => props.theme.foreground};
  }
`
const Description = styled.div`
  margin-bottom: 12px;
`
const ArgsContainer = styled.div`
  margin-bottom: 24px;
`
const SendButton = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: ${(props) => props.theme.backgroundLighter};
  border-radius: 4px;
  width: 200px;
  min-height: 50px;
  margin-bottom: 24px;
  cursor: pointer;
  color: white;
  transition: background-color 0.25s ease-in-out;

  &:hover {
    background-color: #e73435;
  }
`
const ArgContainer = styled.div`
  &:not(:last-child) {
    margin-bottom: 12px;
  }
`
const ArgName = styled.div`
  margin-bottom: 8px;
`
const ArgInput = styled.input`
  padding: 10px 12px;
  outline: none;
  border-radius: 4px;
  width: 90%;
  border: none;
  font-size: 16px;
`

// TODO: This item thing is getting complicated, move it out!
// TODO: Better typing
function customCommandItemReducer(state: any, action: any) {
  switch (action.type) {
    case "UPDATE_ARG":
      return produce(state, (draftState) => {
        draftState[action.payload.argName] = action.payload.value
      })
    default:
      return state
  }
}

function CustomCommandItem({
  customCommand,
  sendCustomCommand,
  isHidden,
  onToggleHidden,
}: {
  customCommand: CustomCommand
  sendCustomCommand: (command: any, args: any) => void
  isHidden: boolean
  onToggleHidden: (command: string) => void
}) {
  const [state, dispatch] = useReducer(customCommandItemReducer, customCommand.args, (args) => {
    if (!args) return {}

    const argMap = {}

    args.forEach((arg) => {
      argMap[arg.name] = ""
    })

    return argMap
  })

  return (
    <ButtonContianer>
      <CommandTitleRow>
        <Title>{customCommand.title || customCommand.command}</Title>
        <HideButton onClick={() => onToggleHidden(customCommand.command)}>
          {isHidden ? <MdVisibility size={18} /> : <MdVisibilityOff size={18} />}
          {isHidden ? "Unhide" : "Hide"}
        </HideButton>
      </CommandTitleRow>
      <Description>{customCommand.description || "No Description Provided"}</Description>
      {!!customCommand.args && customCommand.args.length > 0 && (
        <ArgsContainer>
          {customCommand.args.map((arg) => {
            return (
              <ArgContainer key={arg.name}>
                <ArgName>{arg.name}</ArgName>
                <ArgInput
                  type="text"
                  placeholder={arg.name}
                  value={state[arg.name]}
                  onChange={(e) => {
                    dispatch({
                      type: "UPDATE_ARG",
                      payload: {
                        argName: arg.name,
                        value: e.target.value,
                      },
                    })
                  }}
                />
              </ArgContainer>
            )
          })}
        </ArgsContainer>
      )}
      <SendButton
        onClick={() => {
          sendCustomCommand(customCommand.command, state)
        }}
      >
        Send Command
      </SendButton>
    </ButtonContianer>
  )
}

function CustomCommands() {
  const [isSearchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [activeTab, setActiveTab] = useState<"commands" | "hidden">("commands")
  const [hiddenCommands, setHiddenCommands] = useState<string[]>(loadHiddenCommands)

  const { customCommands, sendCustomCommand } = useContext(CustomCommandsContext)

  const toggleHidden = (command: string) => {
    setHiddenCommands((prev) => {
      const next = prev.includes(command)
        ? prev.filter((c) => c !== command)
        : [...prev, command]
      try {
        localStorage.setItem(HIDDEN_COMMANDS_KEY, JSON.stringify(next))
      } catch {
        // ignore persistence failures
      }
      return next
    })
  }

  // Split by the active tab, then apply the search filter within that tab.
  const showingHidden = activeTab === "hidden"
  const inTab = customCommands.filter((cc) =>
    showingHidden ? hiddenCommands.includes(cc.command) : !hiddenCommands.includes(cc.command)
  )

  const lowerSearch = search.toLowerCase()
  const visibleCommands =
    search !== ""
      ? inTab.filter(
          (cc) =>
            cc.command.toLowerCase().indexOf(lowerSearch) > -1 ||
            (cc.title || "").toLowerCase().indexOf(lowerSearch) > -1 ||
            (cc.description || "").toLowerCase().indexOf(lowerSearch) > -1
        )
      : inTab

  return (
    <Container>
      <Header
        isDraggable
        tabs={[
          {
            text: "Commands",
            icon: MdListAlt,
            isActive: !showingHidden,
            onClick: () => setActiveTab("commands"),
          },
          {
            text: "Hidden",
            icon: MdVisibilityOff,
            isActive: showingHidden,
            onClick: () => setActiveTab("hidden"),
          },
        ]}
        actions={[
          {
            tip: "Search",
            icon: MdSearch,
            onClick: () => {
              setSearchOpen(!isSearchOpen)
            },
          },
        ]}
      >
        {isSearchOpen && (
          <SearchContainer>
            <SearchLabel>Search</SearchLabel>
            <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} />
          </SearchContainer>
        )}
      </Header>
      <CommandsContainer>
        {visibleCommands.length === 0 ? (
          <EmptyState
            icon={showingHidden ? MdVisibilityOff : FaMagic}
            title={showingHidden ? "No Hidden Commands" : "No Custom Commands"}
          >
            {showingHidden
              ? "Commands you hide from the Commands tab will show here."
              : "When your app registers a custom command it will show here!"}
          </EmptyState>
        ) : (
          visibleCommands.map((cc) => (
            <CustomCommandItem
              key={`${cc.clientId}-${cc.id}`}
              customCommand={cc}
              sendCustomCommand={sendCustomCommand}
              isHidden={hiddenCommands.includes(cc.command)}
              onToggleHidden={toggleHidden}
            />
          ))
        )}
      </CommandsContainer>
    </Container>
  )
}

export default CustomCommands
