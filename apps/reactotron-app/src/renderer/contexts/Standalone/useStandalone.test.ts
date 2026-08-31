import { act, renderHook } from "@testing-library/react"

import useStandalone from "./useStandalone"

describe("contexts/Standalone/useStandalone", () => {
  describe("Connection Handling", () => {
    it("should handle new connections and add them to our list", () => {
      const { result } = renderHook(() => useStandalone())

      expect(result.current.connections.length).toEqual(0)
      expect(result.current.selectedClientId).toEqual(null)

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.connections[0]).toEqual({
        clientId: "1234",
        id: 0,
        platform: "ios",
        commands: [],
        connected: true,
      })
      expect(result.current.selectedClientId).toEqual("1234")
    })

    it("should not recreate an existing connection but should update the connected status", () => {
      const { result } = renderHook(() => useStandalone())

      expect(result.current.connections.length).toEqual(0)

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      act(() => {
        // Try and duplicate the connection
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.connections[0]).toEqual({
        clientId: "1234",
        id: 0,
        platform: "ios",
        commands: [],
        connected: true,
      })
    })

    it("should grab orphaned commands for this connection", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.commandReceived({ connectionId: 0, payload: true })
      })

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.orphanedCommands.length).toEqual(0)
      expect(result.current.connections[0].commands.length).toEqual(1)
      expect(result.current.connections[0].commands[0]).toEqual({
        connectionId: 0,
        payload: true,
      })
    })

    it("should not switch selected connections if there are more then one", () => {
      const { result } = renderHook(() => useStandalone())

      expect(result.current.selectedClientId).toEqual(null)

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")

      act(() => {
        result.current.connectionEstablished({
          clientId: "12345",
          id: 1,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")
    })

    it("should mark a connection as disconnected", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.connections[0].connected).toBeTruthy()

      act(() => {
        result.current.connectionDisconnected({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.connections[0].connected).toBeFalsy()
    })

    it("should not change the selected connection id if this was not the selected connection", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      act(() => {
        result.current.connectionEstablished({
          clientId: "567",
          id: 1,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")

      act(() => {
        result.current.connectionDisconnected({
          clientId: "567",
          id: 1,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")
    })

    it("should change the selected client id if there is another connection available", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      act(() => {
        result.current.connectionEstablished({
          clientId: "567",
          id: 1,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")

      act(() => {
        result.current.connectionDisconnected({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("567")
    })

    it("should clear out the selected connection id if there are no other connections available", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")

      act(() => {
        result.current.connectionDisconnected({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual(null)
    })

    it("should not change to a client id that doesn't exist", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")

      act(() => {
        result.current.selectConnection("456")
      })

      expect(result.current.selectedClientId).toEqual("1234")
    })

    it("should change to a new selected connection", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      act(() => {
        result.current.connectionEstablished({
          clientId: "456",
          id: 1,
          platform: "ios",
        })
      })

      expect(result.current.selectedClientId).toEqual("1234")

      act(() => {
        result.current.selectConnection("456")
      })

      expect(result.current.selectedClientId).toEqual("456")
    })
  })

  describe("Stale connection cleanup", () => {
    const MINUTE = 60 * 1000

    it("removes a disconnected connection once it is inactive past the max age", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({ clientId: "1234", id: 0, platform: "ios" })
      })
      act(() => {
        result.current.connectionDisconnected({ clientId: "1234", id: 0, platform: "ios" })
      })

      expect(result.current.connections.length).toEqual(1)

      act(() => {
        result.current.removeStaleConnections(Date.now() + 6 * MINUTE, 5 * MINUTE)
      })

      expect(result.current.connections.length).toEqual(0)
    })

    it("keeps a disconnected connection that is still within the max age", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({ clientId: "1234", id: 0, platform: "ios" })
      })
      act(() => {
        result.current.connectionDisconnected({ clientId: "1234", id: 0, platform: "ios" })
      })

      act(() => {
        result.current.removeStaleConnections(Date.now() + 1 * MINUTE, 5 * MINUTE)
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.connections[0].connected).toBeFalsy()
    })

    it("never removes a connected connection, however old", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({ clientId: "1234", id: 0, platform: "ios" })
      })

      act(() => {
        result.current.removeStaleConnections(Date.now() + 999 * MINUTE, 5 * MINUTE)
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.connections[0].connected).toBeTruthy()
    })

    it("drops a stale duplicate of the same device when it reconnects with a new client id", () => {
      const { result } = renderHook(() => useStandalone())

      const device = { platform: "android" as const, name: "Pixel 7", platformVersion: "34" }

      act(() => {
        result.current.connectionEstablished({ ...device, clientId: "old", id: 0 })
      })
      act(() => {
        result.current.connectionDisconnected({ ...device, clientId: "old", id: 0 })
      })
      act(() => {
        // Same physical device, fresh session → new clientId.
        result.current.connectionEstablished({ ...device, clientId: "new", id: 1 })
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.connections[0].clientId).toEqual("new")
      expect(result.current.connections[0].connected).toBeTruthy()
    })

    it("keeps the selected connection intact when pruning a different stale device", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({ clientId: "keep", id: 0, platform: "ios", name: "A" })
      })
      act(() => {
        result.current.connectionEstablished({ clientId: "gone", id: 1, platform: "ios", name: "B" })
      })
      act(() => {
        result.current.connectionDisconnected({ clientId: "gone", id: 1, platform: "ios", name: "B" })
      })

      expect(result.current.selectedClientId).toEqual("keep")

      act(() => {
        result.current.removeStaleConnections(Date.now() + 6 * MINUTE, 5 * MINUTE)
      })

      expect(result.current.connections.length).toEqual(1)
      expect(result.current.selectedClientId).toEqual("keep")
    })
  })

  describe("Command Handling", () => {
    it("should store commands without a client id as orphaned commands", () => {
      const { result } = renderHook(() => useStandalone())

      expect(result.current.orphanedCommands.length).toEqual(0)

      act(() => {
        result.current.commandReceived({ connectionId: 1, payload: true })
      })

      expect(result.current.orphanedCommands.length).toEqual(1)
      expect(result.current.orphanedCommands[0]).toEqual({ connectionId: 1, payload: true })
    })

    it("should clear commands from a connection", () => {
      const { result } = renderHook(() => useStandalone())

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      act(() => {
        result.current.commandReceived({ clientId: "1234", payload: true })
      })

      expect(result.current.connections[0].commands.length).toEqual(1)
      expect(result.current.connections[0].commands[0]).toEqual({ clientId: "1234", payload: true })

      act(() => {
        result.current.clearSelectedConnectionCommands()
      })

      expect(result.current.connections[0].commands.length).toEqual(0)
    })

    it("should add a command received listener and it should be called when a command is received", () => {
      const { result } = renderHook(() => useStandalone())
      const mockListener = jest.fn()

      act(() => {
        result.current.connectionEstablished({
          clientId: "1234",
          id: 0,
          platform: "ios",
        })
      })

      act(() => {
        result.current.addCommandListener(mockListener)
      })

      act(() => {
        result.current.commandReceived({ clientId: "1234", payload: true })
      })

      expect(mockListener).toHaveBeenCalledWith({ clientId: "1234", payload: true })
    })
  })
})
