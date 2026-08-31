import { useCallback, useEffect, useReducer } from "react"
import { produce } from "immer"

// Disconnected devices linger in the carousel so a reload/reconnect keeps its
// place and command history. After this long with no reconnect they are dropped.
export const STALE_CONNECTION_MAX_AGE_MS = 5 * 60 * 1000
// How often the hook sweeps for stale disconnected connections.
const STALE_SWEEP_INTERVAL_MS = 60 * 1000

export enum ActionTypes {
  ServerStarted = "SERVER_STARTED",
  ServerStopped = "SERVER_STOPPED",
  AddConnection = "ADD_CONNECTION",
  RemoveConnection = "REMOVE_CONNECTION",
  ClearConnectionCommands = "CLEAR_CONNECTION_COMMANDS",
  CommandReceived = "COMMAND_RECEIVED",
  ChangeSelectedClientId = "CHANGE_SELECTED_CLIENT_ID",
  AddCommandHandler = "ADD_COMMAND_HANDLER",
  PortUnavailable = "PORT_UNAVAILABLE",
  RemoveStaleConnections = "REMOVE_STALE_CONNECTIONS",
}

// A device fingerprint independent of clientId. The excellence app doesn't persist
// its clientId, so a reconnect arrives with a fresh one — without this the old
// (now disconnected) entry and the new one would both sit in the carousel as
// "duplicates" of the same physical device.
function connectionIdentity(c: {
  platform?: string
  name?: string
  platformVersion?: string
  osRelease?: string
  userAgent?: string
}): string {
  return [c.platform, c.name, c.platformVersion, c.osRelease, c.userAgent]
    .map((v) => v ?? "")
    .join("|")
}

export type ServerStatus = "stopped" | "portUnavailable" | "started"

export interface ReactotronConnection {
  // Stuff shipped from core-server
  id: number
  clientId: string

  // TODO: Nullable maybe?
  platform: "ios" | "android" | "browser"
  name?: string
  platformVersion?: string
  osRelease?: string
  userAgent?: string
}

export interface Connection extends ReactotronConnection {
  // Stuff that reactotron adds
  commands: any[]
  connected: boolean
  // When the connection last dropped. Set on disconnect, cleared on reconnect;
  // undefined while connected. Drives the 5-minute stale sweep.
  disconnectedAt?: number
}

interface State {
  serverStatus: ServerStatus
  connections: Connection[]
  selectedClientId: string
  orphanedCommands: any[] // Command[]
  commandListeners: ((command: any) => void)[] // ((command: Command) => void)[]
}

type Action =
  | { type: ActionTypes.ServerStarted; payload: undefined }
  | { type: ActionTypes.ServerStopped; payload: undefined }
  | {
      type: ActionTypes.AddConnection | ActionTypes.RemoveConnection
      payload: ReactotronConnection
    }
  | { type: ActionTypes.ChangeSelectedClientId; payload: string }
  | { type: ActionTypes.CommandReceived; payload: any } // TODO: Type this better!
  | { type: ActionTypes.ClearConnectionCommands }
  | { type: ActionTypes.AddCommandHandler; payload: (command: any) => void }
  | { type: ActionTypes.PortUnavailable; payload: undefined }
  | { type: ActionTypes.RemoveStaleConnections; payload: { now: number; maxAgeMs: number } }

export function reducer(state: State, action: Action) {
  switch (action.type) {
    case ActionTypes.ServerStarted:
      return produce(state, (draftState) => {
        draftState.serverStatus = "started"
      })
    case ActionTypes.ServerStopped:
      return produce(state, (draftState) => {
        draftState.serverStatus = "stopped"
      })
    case ActionTypes.AddConnection:
      return produce(state, (draftState) => {
        let existingConnection = draftState.connections.find(
          (c) => c.clientId === action.payload.clientId
        )

        if (existingConnection) {
          existingConnection.connected = true
          existingConnection.disconnectedAt = undefined
        } else {
          existingConnection = {
            ...action.payload,
            commands: [],
            connected: true,
          }

          draftState.connections.push(existingConnection)
        }

        // Drop any leftover disconnected entry for the *same physical device*
        // that reconnected under a different clientId, so the carousel shows one
        // item per device instead of a stale duplicate beside the fresh one.
        const identity = connectionIdentity(action.payload)
        draftState.connections = draftState.connections.filter(
          (c) =>
            c.clientId === action.payload.clientId ||
            c.connected ||
            connectionIdentity(c) !== identity
        )

        if (draftState.orphanedCommands.length > 0) {
          // TODO: Make this better... filtering this list twice probably is a terrible idea.
          const orphanedCommands = draftState.orphanedCommands.filter(
            (oc) => oc.connectionId === action.payload.id
          )

          // TODO: Consider if we need to do a one time sort of these... just in case.
          existingConnection.commands.push(...orphanedCommands)

          draftState.orphanedCommands = draftState.orphanedCommands.filter(
            (oc) => oc.connectionId !== action.payload.id
          )
        }

        // TODO: Figure out if we can stop having these dumb commands so early. Make core client only send once we actually have a client ID!

        const filteredConnections = draftState.connections.filter((c) => c.connected)

        if (filteredConnections.length === 1) {
          draftState.selectedClientId = filteredConnections[0].clientId
        }

        // Change the server status to started if it wasn't already
        draftState.serverStatus = "started"
      })
    case ActionTypes.RemoveConnection:
      return produce(state, (draftState) => {
        const existingConnection = draftState.connections.find(
          (c) => c.clientId === action.payload.clientId
        )

        if (!existingConnection) return

        existingConnection.connected = false
        existingConnection.disconnectedAt = Date.now()

        if (draftState.selectedClientId === action.payload.clientId) {
          const filteredConnections = draftState.connections.filter((c) => c.connected)

          if (filteredConnections.length > 0) {
            draftState.selectedClientId = filteredConnections[0].clientId
          } else {
            draftState.selectedClientId = null
          }
        }
      })
    case ActionTypes.CommandReceived:
      return produce(state, (draftState) => {
        if (!action.payload.clientId) {
          draftState.orphanedCommands.push(action.payload)
          return
        }

        const connection = draftState.connections.find(
          (c) => c.clientId === action.payload.clientId
        )

        if (!connection) {
          console.error("Command received for unknown connection", action.payload)
          return
        }

        connection.commands = [action.payload, ...connection.commands]
      })
    case ActionTypes.ClearConnectionCommands:
      return produce(state, (draftState) => {
        if (!draftState.selectedClientId) return

        const selectedConnection = draftState.connections.find(
          (c) => c.clientId === draftState.selectedClientId
        )

        if (!selectedConnection) return

        selectedConnection.commands = []
      })
    case ActionTypes.ChangeSelectedClientId:
      return produce(state, (draftState) => {
        const selectedConnection = draftState.connections.find((c) => c.clientId === action.payload)

        if (!selectedConnection) return

        draftState.selectedClientId = action.payload
      })
    case ActionTypes.AddCommandHandler:
      return produce(state, (draftState) => {
        draftState.commandListeners.push(action.payload)
      })
    case ActionTypes.RemoveStaleConnections:
      return produce(state, (draftState) => {
        const { now, maxAgeMs } = action.payload

        draftState.connections = draftState.connections.filter(
          (c) => c.connected || c.disconnectedAt == null || now - c.disconnectedAt < maxAgeMs
        )

        // If the pruned set included the selected connection, fall back to a
        // connected one (or nothing).
        const stillPresent = draftState.connections.some(
          (c) => c.clientId === draftState.selectedClientId
        )
        if (!stillPresent) {
          const firstConnected = draftState.connections.find((c) => c.connected)
          draftState.selectedClientId = firstConnected ? firstConnected.clientId : null
        }
      })
    case ActionTypes.PortUnavailable:
      return produce(state, (draftState) => {
        console.error("Port unavailable!")
        draftState.serverStatus = "portUnavailable"
      })
    default:
      return state
  }
}

function useStandalone() {
  const [state, dispatch] = useReducer(reducer, {
    serverStatus: "stopped",
    connections: [],
    selectedClientId: null,
    orphanedCommands: [],
    commandListeners: [],
  })

  // Called when the server successfully starts
  const serverStarted = useCallback(() => {
    dispatch({ type: ActionTypes.ServerStarted, payload: undefined })
  }, [])

  // Called when the server stops
  const serverStopped = useCallback(() => {
    dispatch({ type: ActionTypes.ServerStopped, payload: undefined })
  }, [])

  // Called when we have client details. NOTE: Commands can start flying in before this gets called!
  const connectionEstablished = useCallback((connection: ReactotronConnection) => {
    dispatch({
      type: ActionTypes.AddConnection,
      payload: connection,
    })
  }, [])

  // Called when commands are flowing in.
  const commandReceived = useCallback(
    (command: any) => {
      // First dispatch to update state
      dispatch({ type: ActionTypes.CommandReceived, payload: command })

      // Then notify listeners
      state.commandListeners.forEach((cl) => cl(command))
    },
    [state.commandListeners]
  )

  // Called when a client disconnects. NOTE: They could be coming back. This could happen with a reload of the simulator!
  const connectionDisconnected = useCallback((connection: ReactotronConnection) => {
    dispatch({ type: ActionTypes.RemoveConnection, payload: connection })
  }, [])

  const clearSelectedConnectionCommands = useCallback(() => {
    dispatch({ type: ActionTypes.ClearConnectionCommands })
  }, [])

  const selectConnection = useCallback((clientId: string) => {
    dispatch({ type: ActionTypes.ChangeSelectedClientId, payload: clientId })
  }, [])

  const addCommandListener = useCallback((callback: (command: any) => void) => {
    dispatch({ type: ActionTypes.AddCommandHandler, payload: callback })
  }, [])

  const portUnavailable = useCallback(() => {
    dispatch({ type: ActionTypes.PortUnavailable, payload: undefined })
  }, [])

  // Prune disconnected connections inactive past maxAgeMs. Params are injectable
  // so the reducer stays a pure, deterministically-testable function.
  const removeStaleConnections = useCallback(
    (now: number = Date.now(), maxAgeMs: number = STALE_CONNECTION_MAX_AGE_MS) => {
      dispatch({ type: ActionTypes.RemoveStaleConnections, payload: { now, maxAgeMs } })
    },
    []
  )

  // Sweep on an interval so a device that disconnected and never came back
  // eventually leaves the carousel on its own.
  useEffect(() => {
    const handle = setInterval(() => removeStaleConnections(), STALE_SWEEP_INTERVAL_MS)
    return () => clearInterval(handle)
  }, [removeStaleConnections])

  return {
    ...state,
    selectedConnection: state.connections.find((c) => c.clientId === state.selectedClientId),
    selectConnection,
    serverStarted,
    serverStopped,
    connectionEstablished,
    connectionDisconnected,
    commandReceived,
    clearSelectedConnectionCommands,
    addCommandListener,
    portUnavailable,
    removeStaleConnections,
  }
}

export default useStandalone
