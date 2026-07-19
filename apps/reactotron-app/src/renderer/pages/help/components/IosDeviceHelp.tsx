import React from "react"
import { ipcRenderer } from "electron"
import styled from "styled-components"
import { IoReloadOutline as RestartAppIcon } from "react-icons/io5"
import { MdDeleteSweep as ClearStorageIcon, MdRefresh } from "react-icons/md"
import { FaApple } from "react-icons/fa"
import { EmptyState, Tooltip } from "reactotron-core-ui"
import { ItemContainer, ItemIconContainer } from "../SharedStyles"

// Persisted so the bundle id survives restarts, the same way the FCM tab keeps
// its project id.
const BUNDLE_ID_KEY = "ios.bundleId"

interface IosSimulator {
  udid: string
  name: string
}

const Container = styled.div`
  margin: 50px 0px;
`
const TitleContainer = styled.div`
  display: flex;
  margin: 10px 0;
  padding-bottom: 10px;
  border-bottom: 1px solid ${(props) => props.theme.highlight};
  justify-content: space-between;
  align-items: baseline;
  gap: 20px;
`
const Title = styled.div`
  font-size: 18px;
  color: ${(props) => props.theme.foregroundLight};
`
const RefreshIconContainer = styled.div`
  cursor: pointer;
  color: ${(props) => props.theme.foregroundDark};

  &:hover {
    color: ${(props) => props.theme.foregroundLight};
  }
`
const ListContainer = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  margin-top: 10px;
  color: ${(props) => props.theme.foreground};
`
const ButtonsContainer = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  margin-top: 0px;
`
const DeviceName = styled.div`
  font-size: 16px;
  margin-top: 15px;
  margin-bottom: 0px;
  color: ${(props) => props.theme.tag};
`
const BundleIdContainer = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: 10px;
  padding: 10px;
  border-radius: 5px;
  border: 1px solid ${(props) => props.theme.chromeLine};
  background-color: ${(props) => props.theme.chrome};
`
const FieldLabel = styled.label`
  font-size: 12px;
  color: ${(props) => props.theme.foregroundDark};
  margin-bottom: 4px;
`
const BundleIdInput = styled.input`
  border-radius: 4px;
  padding: 8px;
  background-color: ${(props) => props.theme.backgroundDarker};
  border: 1px solid ${(props) => props.theme.chromeLine};
  color: ${(props) => props.theme.foreground};
  font: inherit;
`
const Result = styled.div<{ $ok: boolean }>`
  margin-top: 8px;
  font-size: 12px;
  color: ${(props) => (props.$ok ? "#2ecc71" : "#ff5d5d")};
`

function IosDeviceHelp() {
  const [devices, setDevices] = React.useState<IosSimulator[]>([])
  const [bundleId, setBundleId] = React.useState(
    () => window.localStorage?.getItem(BUNDLE_ID_KEY) ?? ""
  )
  const [result, setResult] = React.useState<{ ok: boolean; output: string } | null>(null)

  const refresh = React.useCallback(() => ipcRenderer.send("get-ios-device-list"), [])

  React.useEffect(() => {
    const onList = (_event: any, list: IosSimulator[]) => setDevices(list ?? [])
    const onResult = (_event: any, payload: { ok: boolean; output: string }) => setResult(payload)

    ipcRenderer.on("ios-device-list", onList)
    ipcRenderer.on("ios-action-result", onResult)
    refresh()

    // simctl has no "watch" equivalent to adb track-devices, so poll gently to
    // notice a simulator being booted or shut down.
    const poll = setInterval(refresh, 5000)

    return () => {
      clearInterval(poll)
      ipcRenderer.removeListener("ios-device-list", onList)
      ipcRenderer.removeListener("ios-action-result", onResult)
    }
  }, [refresh])

  const onBundleId = (value: string) => {
    setBundleId(value)
    window.localStorage?.setItem(BUNDLE_ID_KEY, value)
  }

  const canAct = bundleId.trim() !== ""

  return (
    <Container>
      <TitleContainer>
        <Title>
          {devices.length} iOS Simulator{devices.length !== 1 ? "s" : ""} Booted:
        </Title>
        <RefreshIconContainer onClick={refresh} data-tip="Refresh simulator list" data-for="ios-refresh">
          <MdRefresh size={20} />
          <Tooltip id="ios-refresh" multiline />
        </RefreshIconContainer>
      </TitleContainer>

      <ListContainer>
        {devices.length === 0 ? (
          <EmptyState icon={FaApple}>No booted iOS simulators.</EmptyState>
        ) : (
          <>
            <BundleIdContainer>
              <FieldLabel>App bundle ID (required for the actions below)</FieldLabel>
              <BundleIdInput
                placeholder="com.your.app"
                value={bundleId}
                onChange={(e) => onBundleId(e.target.value)}
              />
              {result && <Result $ok={result.ok}>{result.output}</Result>}
            </BundleIdContainer>

            {devices.map((device) => (
              <div key={device.udid}>
                <DeviceName>
                  {device.name} <span style={{ opacity: 0.6 }}>({device.udid.slice(0, 8)}…)</span>
                </DeviceName>
                <ButtonsContainer>
                  <ItemContainer
                    style={{ opacity: canAct ? 1 : 0.5 }}
                    onClick={() =>
                      canAct && ipcRenderer.send("ios-restart-app", device.udid, bundleId.trim())
                    }
                    data-tip="Terminates and relaunches the app on this simulator,<br />which re-pulls the JS bundle from Metro. The iOS equivalent of Reload."
                    data-for="ios-restart"
                  >
                    <ItemIconContainer>
                      <RestartAppIcon size={40} />
                    </ItemIconContainer>
                    Restart App
                    <Tooltip id="ios-restart" multiline />
                  </ItemContainer>

                  <ItemContainer
                    style={{ opacity: canAct ? 1 : 0.5 }}
                    onClick={() =>
                      canAct &&
                      ipcRenderer.send("ios-clear-app-storage", device.udid, bundleId.trim())
                    }
                    data-tip="Erases the app's data container on this simulator<br />(AsyncStorage, caches) and relaunches it. Asks for confirmation."
                    data-for="ios-clear"
                  >
                    <ItemIconContainer>
                      <ClearStorageIcon size={40} />
                    </ItemIconContainer>
                    Clear App Storage
                    <Tooltip id="ios-clear" multiline />
                  </ItemContainer>
                </ButtonsContainer>
              </div>
            ))}
          </>
        )}
      </ListContainer>
    </Container>
  )
}

export default IosDeviceHelp
