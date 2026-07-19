import { useReducer, useEffect } from "react"

import { CommandType } from "reactotron-core-contract"
import type { HiddenCommandKey } from "../../utils/filterCommands"

export enum StorageKey {
  ReversedOrder = "ReactotronTimelineReversedOrder",
  HiddenCommands = "ReactotronTimelineHiddenCommands",
}

interface TimelineState {
  isSearchOpen: boolean
  search: string
  isFilterOpen: boolean
  isReversed: boolean
  hiddenCommands: HiddenCommandKey[]
}

enum TimelineActionType {
  SearchOpen = "SEARCH_OPEN",
  SearchClose = "SEARCH_CLOSE",
  SearchSet = "SEARCH_SET",
  FilterOpen = "FILTER_OPEN",
  FilterClose = "FILTER_CLOSE",
  OrderReverse = "ORDER_REVERSE",
  OrderRegular = "ORDER_REGULAR",
  HiddenCommandsSet = "HIDDENCOMMANDS_SET",
}

type Action =
  | {
      type:
        | TimelineActionType.SearchOpen
        | TimelineActionType.SearchClose
        | TimelineActionType.FilterOpen
        | TimelineActionType.FilterClose
        | TimelineActionType.OrderReverse
        | TimelineActionType.OrderRegular
    }
  | {
      type: TimelineActionType.SearchSet
      payload: string
    }
  | {
      type: TimelineActionType.HiddenCommandsSet
      payload: HiddenCommandKey[]
    }

function timelineReducer(state: TimelineState, action: Action) {
  switch (action.type) {
    case TimelineActionType.SearchOpen:
      return { ...state, isSearchOpen: true }
    case TimelineActionType.SearchClose:
      return { ...state, isSearchOpen: false }
    case TimelineActionType.SearchSet:
      return { ...state, search: action.payload }
    case TimelineActionType.FilterOpen:
      return { ...state, isFilterOpen: true }
    case TimelineActionType.FilterClose:
      return { ...state, isFilterOpen: false }
    case TimelineActionType.OrderReverse:
      return { ...state, isReversed: true }
    case TimelineActionType.OrderRegular:
      return { ...state, isReversed: false }
    case TimelineActionType.HiddenCommandsSet:
      return { ...state, hiddenCommands: action.payload }
    default:
      return state
  }
}

function useTimeline() {
  const [state, dispatch] = useReducer(timelineReducer, {
    isSearchOpen: false,
    search: "",
    isFilterOpen: false,
    isReversed: false,
    hiddenCommands: [],
  })

  // Load some values
  useEffect(() => {
    // Default to "reversed" (newest entry at the bottom), matching React Native
    // dev tools / a console: new lines append below and auto-scroll follows down.
    // An explicit saved choice still wins.
    const storedOrder = localStorage.getItem(StorageKey.ReversedOrder)
    const isReversed = storedOrder ? storedOrder === "reversed" : true
    // Default-hide the noisy state buckets on first run; a saved choice (even an
    // empty array) is respected once present.
    // - state.values.change  ("SUBSCRIPTIONS") — streams while a store is expanded.
    // - state.values.response ("STATE") — the reply to a root snapshot request,
    //   which the State > Stores tab issues on open/refresh. It carries the whole
    //   store graph, so leaving it visible floods the timeline with giant dumps.
    const storedHidden = localStorage.getItem(StorageKey.HiddenCommands)
    const hiddenCommands = storedHidden
      ? JSON.parse(storedHidden)
      : [CommandType.StateValuesChange, CommandType.StateValuesResponse]

    dispatch({
      type: isReversed ? TimelineActionType.OrderReverse : TimelineActionType.OrderRegular,
    })

    dispatch({
      type: TimelineActionType.HiddenCommandsSet,
      payload: hiddenCommands,
    })
  }, [])

  // Setup event handlers
  const toggleSearch = () => {
    dispatch({
      type: state.isSearchOpen ? TimelineActionType.SearchClose : TimelineActionType.SearchOpen,
    })
  }

  const openSearch = () => {
    dispatch({
      type: TimelineActionType.SearchOpen,
    })
  }

  const closeSearch = () => {
    dispatch({
      type: TimelineActionType.SearchClose,
    })
  }

  const setSearch = (search: string) => {
    dispatch({
      type: TimelineActionType.SearchSet,
      payload: search,
    })
  }

  const openFilter = () => {
    dispatch({
      type: TimelineActionType.FilterOpen,
    })
  }

  const closeFilter = () => {
    dispatch({
      type: TimelineActionType.FilterClose,
    })
  }

  const toggleReverse = () => {
    const isReversed = !state.isReversed

    localStorage.setItem(StorageKey.ReversedOrder, isReversed ? "reversed" : "regular")

    dispatch({
      type: isReversed ? TimelineActionType.OrderReverse : TimelineActionType.OrderRegular,
    })
  }

  const setHiddenCommands = (hiddenCommands: HiddenCommandKey[]) => {
    localStorage.setItem(StorageKey.HiddenCommands, JSON.stringify(hiddenCommands))

    dispatch({
      type: TimelineActionType.HiddenCommandsSet,
      payload: hiddenCommands,
    })
  }

  return {
    isSearchOpen: state.isSearchOpen,
    toggleSearch,
    openSearch,
    closeSearch,
    search: state.search,
    setSearch,
    isFilterOpen: state.isFilterOpen,
    openFilter,
    closeFilter,
    isReversed: state.isReversed,
    toggleReverse,
    hiddenCommands: state.hiddenCommands,
    setHiddenCommands,
  }
}

export default useTimeline
