import { CommandType } from "reactotron-core-contract"
import type { CommandTypeKey } from "reactotron-core-contract"
import { escapeRegex } from "../escape-regex"

function path(...searchPath) {
  return (obj) => {
    let scaledObj = obj

    for (let i = 0; i < searchPath.length; i++) {
      scaledObj = scaledObj[searchPath[i]]

      if (typeof scaledObj === "undefined" || scaledObj === null) return null
    }

    return scaledObj
  }
}

const COMMON_MATCHING_PATHS = [
  path("type"),
  path("payload", "message"),
  path("payload", "preview"),
  path("payload", "name"),
  path("payload", "path"),
  path("payload", "triggerType"),
  path("payload", "description"),
  path("payload", "request", "url"),
  path("payload", "request", "data"),
]

export function filterSearch(commands: any[], search: string) {
  const trimmedSearch = (search || "").trim()

  if (trimmedSearch === "") return [...commands]

  const searchRegex = new RegExp(escapeRegex(trimmedSearch).replace(/\s/, "."), "i")

  const matching = (value: string) => {
    if (!value) {
      return false
    }

    if (typeof value === "string") {
      return searchRegex.test(value)
    } else {
      try {
        const stringifiedValue = JSON.stringify(value)
        return searchRegex.test(stringifiedValue)
      } catch (error) {
        // console.log("Error stringifying value", value, error)
        return false
      }
    }
  }

  return commands.filter(
    (command) =>
      COMMON_MATCHING_PATHS.filter((c) => {
        if (matching(c(command))) return true
        if (
          command.type === CommandType.Log &&
          (matching("debug") || matching("warning") || matching("error"))
        )
          return true
        if (command.type === CommandType.ClientIntro && matching("connection")) return true
        return false
      }).length > 0
  )
}

// This app's custom loggers all arrive as `display` commands distinguished only
// by an emoji prefix on payload.name, so a single "Custom Display" checkbox would
// hide every logger at once. These tags let each logger be filtered on its own,
// using pseudo keys of the form `display:<tag>` alongside real command types.
export const DISPLAY_FILTER_PREFIX = "display:"
export const KNOWN_DISPLAY_TAGS = ["🌐", "🗄️", "📈", "🟣"]

// A hidden entry is either a real CommandType or a `display:<tag>` pseudo key.
export type HiddenCommandKey = CommandTypeKey | string

function displayTagOf(command: any): string | null {
  const name: string = command?.payload?.name ?? ""
  return KNOWN_DISPLAY_TAGS.find((tag) => name.startsWith(tag)) ?? null
}

export function filterHidden(commands: any[], hiddenCommands: HiddenCommandKey[]) {
  if (hiddenCommands.length === 0) return commands

  return commands.filter((command) => {
    if (command.type === CommandType.Display) {
      const tag = displayTagOf(command)
      // Tagged displays answer only to their own logger toggle; untagged ones
      // fall back to the generic "Custom Display" entry.
      return tag
        ? hiddenCommands.indexOf(`${DISPLAY_FILTER_PREFIX}${tag}`) === -1
        : hiddenCommands.indexOf(CommandType.Display) === -1
    }

    return hiddenCommands.indexOf(command.type) === -1
  })
}

function filterCommands(commands: any[], search: string, hiddenCommands: HiddenCommandKey[]) {
  const searchFilteredCommands = filterSearch(commands, search)
  return filterHidden(searchFilteredCommands, hiddenCommands)
}

export default filterCommands
