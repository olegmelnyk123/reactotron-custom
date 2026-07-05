import { useContext, useEffect, useReducer, useCallback } from "react"

import { CommandType } from "reactotron-core-contract"
import type { Command } from "reactotron-core-contract"
import ReactotronContext from "../Reactotron"

// Holds a one-shot, static snapshot of every store so the State browser can show
// the full store graph without subscribing (streaming) to all of it. Live values
// for the stores the user toggles "live" arrive separately via subscriptions.
//
// This must be a singleton hook (mounted once by StateProvider): addCommandListener
// has no disposer, so registering it inside a page that re-mounts on navigation
// would stack a new listener every visit.
function useStores() {
  const { sendCommand, addCommandListener } = useContext(ReactotronContext)

  // Latest full snapshot, keyed by store name. Replace-on-set reducer.
  const [stores, setStores] = useReducer(
    (_prev: Record<string, any>, next: Record<string, any>) => next,
    {}
  )

  useEffect(() => {
    if (!addCommandListener) return
    addCommandListener((command: Command) => {
      // Root values.request answers with the whole store graph. We deliberately
      // use values.request (not backup.request) so a refresh here does NOT trip
      // useSnapshots' backup listener and create a phantom snapshot.
      if (command.type !== CommandType.StateValuesResponse) return
      if (command.payload?.path !== "") return
      setStores((command.payload?.value as Record<string, any>) || {})
    })
  }, [addCommandListener])

  // Ask the app for a fresh full snapshot of every store (static, one-shot).
  const requestStores = useCallback(() => {
    sendCommand("state.values.request", { path: "" })
  }, [sendCommand])

  return { stores, requestStores }
}

export default useStores
