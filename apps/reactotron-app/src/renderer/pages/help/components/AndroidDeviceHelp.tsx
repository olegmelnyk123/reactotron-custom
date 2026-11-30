import React from "react"
import { ipcRenderer } from "electron"
import styled from "styled-components"
import { GoGear as SettingsIcon } from "react-icons/go"
import { MdCompareArrows as ReverseTunnelIcon, MdDeleteSweep as ClearStorageIcon } from "react-icons/md"
import { CgSmartphoneShake as ShakeDeviceIcon } from "react-icons/cg"
import { IoReloadOutline as ReloadAppIcon } from "react-icons/io5"
import { EmptyState, Tooltip } from "reactotron-core-ui"
import { FaAndroid } from "react-icons/fa"
import { ItemContainer, ItemIconContainer } from "../SharedStyles"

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
const AndroidDeviceListContainer = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  margin-top: 10px;
  color: ${(props) => props.theme.foreground};
`

const AndroidDeviceButtonsContainer = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  margin-top: 0px;
`
const Text = styled.div`
  margin-right: 4px;
  color: ${(props) => props.theme.foregroundDark};
`
const DeviceID = styled.div`
  font-size: 16px;
  margin-top: 15px;
  margin-bottom: 0px;
  color: ${(props) => props.theme.tag};
`
const HighlightedText = styled.div`
  display: inline-block;
  border-radius: 5px;
  border: 1px solid ${(props) => props.theme.highlight};
  padding: 2px;
  color: ${(props) => props.theme.tag};
  background-color: ${(props) => props.theme.line};
`
const ActionResult = styled.div<{ $ok: boolean }>`
  margin-top: 8px;
  font-size: 12px;
  color: ${(props) => (props.$ok ? "#2ecc71" : "#ff5d5d")};
`
const PortSettingsTitle = styled.div`
  font-size: 18px;
  margin: 10px 0;
  padding-bottom: 2px;
  color: ${(props) => props.theme.foregroundLight};
  border-bottom: 1px solid ${(props) => props.theme.highlight};
`
const PortSettingsContainer = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: 10px;
  padding: 10px;
  border-radius: 5px;
  border: 1px solid ${(props) => props.theme.chromeLine};
  background-color: ${(props) => props.theme.chrome};
`
const PortArgsContainer = styled.div`
  display: flex;
  flex-direction: row;
  margin-top: 10px;
`
const ArgContainer = styled.div`
  &:not(:last-child) {
    margin-right: 12px;
  }
`
const ArgName = styled.div`
  margin-bottom: 8px;
`
const ArgInput = styled.input`
  padding: 10px 12px;
  outline: none;
  border-radius: 4px;
  width: 100px;
  border: none;
  font-size: 16px;
`
// ArgInput is sized for port numbers; a package name needs room to breathe.
const PackageInput = styled(ArgInput)`
  width: 100%;
  max-width: 340px;
`
const PackageRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`
const GrabButton = styled.button`
  padding: 9px 12px;
  border-radius: 4px;
  border: 1px solid ${(props) => props.theme.chromeLine};
  background-color: ${(props) => props.theme.backgroundHighlight};
  color: ${(props) => props.theme.foreground};
  font-size: 13px;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`
const PortSettingsIconContainer = styled.div`
  color: ${(props) => props.theme.foregroundLight};
`

function AndroidDeviceHelp() {
  const [androidDevices, setAndroidDevices] = React.useState([])
  const [portsVisible, setPortsVisible] = React.useState(false)
  const [reactotronPort, setReactotronPort] = React.useState("9090")
  const [metroPort, setMetroPort] = React.useState("8081")
  // Persisted so the package doesn't need retyping every session (mirrors the
  // iOS bundle id field).
  const [packageName, setPackageName] = React.useState(
    () => window.localStorage?.getItem("android.packageName") ?? ""
  )
  const [actionResult, setActionResult] = React.useState<{ ok: boolean; output: string } | null>(
    null
  )

  const [grabbingFrom, setGrabbingFrom] = React.useState<string | null>(null)

  const onPackageName = (value: string) => {
    setPackageName(value)
    window.localStorage?.setItem("android.packageName", value)
  }

  const grabForegroundPackage = async (deviceId: string) => {
    setGrabbingFrom(deviceId)
    try {
      const result: { ok: boolean; pkg?: string; output: string } = await ipcRenderer.invoke(
        "get-foreground-package-android",
        deviceId
      )
      if (result.ok && result.pkg) onPackageName(result.pkg)
      setActionResult({ ok: result.ok, output: result.output })
    } catch (error) {
      setActionResult({ ok: false, output: `Could not read the foreground app: ${error}` })
    } finally {
      setGrabbingFrom(null)
    }
  }

  const onlineDevices = androidDevices.filter((device) => device.state === "device")

  React.useEffect(() => {
    const onResult = (_event: any, payload: { ok: boolean; output: string }) =>
      setActionResult(payload)
    ipcRenderer.on("android-action-result", onResult)
    return () => {
      ipcRenderer.removeListener("android-action-result", onResult)
    }
  }, [])

  // When the page loads, get the list of devices from ADB to help users debug android issues.
  React.useEffect(() => {
    ipcRenderer.on("device-list", (_event, arg) => {
      arg = arg.replace(/(\r\n|\n|\r)/gm, "\n").trim() // Fix newlines
      const rawDevices = arg.split("\n")
      rawDevices.shift() // Remove the first line
      const devices = rawDevices.map((device) => {
        const [id, state] = device.split("\t")
        return { id, state }
      })
      setAndroidDevices(devices)
    })

    ipcRenderer.send("get-device-list")

    return () => {
      ipcRenderer.removeAllListeners("device-list")
    }
  }, [])

  const TitleComponent = React.useCallback(() => {
    return (
      <Title>
        {androidDevices.length} Android Device{androidDevices.length !== 1 ? "s" : ""} Connected via
        USB:
      </Title>
    )
  }, [androidDevices.length])

  return (
    <Container>
      <TitleContainer>
        <TitleComponent />
        <PortSettingsIconContainer
          data-tip="Advanced Port Settings"
          data-for="port-settings"
          onClick={() => setPortsVisible(!portsVisible)}
        >
          <SettingsIcon size={20} />
          <Tooltip id="port-settings" />
        </PortSettingsIconContainer>
      </TitleContainer>
      <Text>
        This shows all android devices connected to your machine via the{" "}
        <HighlightedText>adb devices</HighlightedText> command.
      </Text>
      <Text>
        Android devices can sometimes be tricky to connect to Reactotron. Many issues can be
        resolved by clicking <HighlightedText>Reverse Tunnel</HighlightedText> and then{" "}
        <HighlightedText>Reload App</HighlightedText>.
      </Text>
      <AndroidDeviceListContainer>
        {portsVisible && (
          <PortSettingsContainer>
            <PortSettingsTitle>Advanced Reverse Tunneling Settings:</PortSettingsTitle>
            <Text>
              Adjust these values to the ports you are using for Reactotron and Metro. Most users
              will not need to change these values.
            </Text>
            <PortArgsContainer>
              <ArgContainer key="reactotron-port">
                <ArgName>Reactotron Port:</ArgName>
                <ArgInput
                  type="text"
                  placeholder={reactotronPort}
                  value={reactotronPort}
                  onChange={(e) => setReactotronPort(e.target.value)}
                />
              </ArgContainer>
              <ArgContainer key="metro-port">
                <ArgName>Metro Port:</ArgName>
                <ArgInput
                  type="text"
                  placeholder={metroPort}
                  value={metroPort}
                  onChange={(e) => setMetroPort(e.target.value)}
                />
              </ArgContainer>
            </PortArgsContainer>
          </PortSettingsContainer>
        )}
        {androidDevices.length === 0 ? (
          <EmptyState icon={FaAndroid}>No Android devices connected via USB.</EmptyState>
        ) : (
          <>
            <PortSettingsContainer>
              <ArgName>App package name (required for Clear App Storage):</ArgName>
              <PackageRow>
                <PackageInput
                  type="text"
                  placeholder="com.your.app"
                  value={packageName}
                  onChange={(e) => onPackageName(e.target.value)}
                />
                {onlineDevices.map((device) => (
                  <GrabButton
                    key={device.id}
                    disabled={grabbingFrom !== null}
                    title="Fill in the package of the app currently open on this device"
                    onClick={() => grabForegroundPackage(device.id)}
                  >
                    {grabbingFrom === device.id
                      ? "Reading…"
                      : onlineDevices.length > 1
                        ? `Use open app (${device.id})`
                        : "Use open app"}
                  </GrabButton>
                ))}
              </PackageRow>
              {actionResult && (
                <ActionResult $ok={actionResult.ok}>{actionResult.output}</ActionResult>
              )}
            </PortSettingsContainer>
            <AndroidDeviceList
              devices={androidDevices}
              reactotronPort={reactotronPort}
              metroPort={metroPort}
              packageName={packageName}
            />
          </>
        )}
      </AndroidDeviceListContainer>
    </Container>
  )
}

const AndroidDeviceList = ({
  devices,
  reactotronPort,
  metroPort,
  packageName,
}: {
  devices: any[]
  reactotronPort: string
  metroPort: string
  packageName: string
}) => {
  return (
    <>
      {devices.map((device) => (
        <div key={device.id}>
          <DeviceID>{device.id}</DeviceID>
          <AndroidDeviceButtonsContainer>
            <ItemContainer
              onClick={() =>
                ipcRenderer.send("reverse-tunnel-device", device.id, reactotronPort, metroPort)
              }
              data-tip={`This will allow reactotron to connect to your device via USB<br />by running adb reverse tcp:${reactotronPort} tcp:${reactotronPort}<br /><br />Reload your React Native app after pressing this.`}
              data-for="reverse-tunnel"
            >
              <ItemIconContainer>
                <ReverseTunnelIcon size={40} />
              </ItemIconContainer>
              Reverse Tunnel
              <Tooltip id="reverse-tunnel" multiline />
            </ItemContainer>
            <ItemContainer
              onClick={() => ipcRenderer.send("reload-app", device.id)}
              data-tip="This will reload the React Native app currently running on this device.<br />If you get the React Native red screen, relaunch the app from the build process."
              data-for="reload-app"
            >
              <ItemIconContainer>
                <ReloadAppIcon size={40} />
              </ItemIconContainer>
              Reload App
              <Tooltip id="reload-app" multiline />
            </ItemContainer>
            <ItemContainer
              onClick={() => ipcRenderer.send("shake-device", device.id)}
              data-tip="This will shake the device to bring up<br /> the React Native developer menu."
              data-for="shake-device"
            >
              <ItemIconContainer>
                <ShakeDeviceIcon size={40} />
              </ItemIconContainer>
              Shake
              <Tooltip id="shake-device" multiline />
            </ItemContainer>
            <ItemContainer
              style={{ opacity: packageName.trim() ? 1 : 0.5 }}
              onClick={() =>
                packageName.trim() &&
                ipcRenderer.send("clear-app-storage-android", device.id, packageName.trim())
              }
              data-tip="Runs adb shell pm clear to erase the app's data<br />(AsyncStorage, databases, caches, login state) and force-stop it.<br />Asks for confirmation first."
              data-for="clear-app-storage"
            >
              <ItemIconContainer>
                <ClearStorageIcon size={40} />
              </ItemIconContainer>
              Clear App Storage
              <Tooltip id="clear-app-storage" multiline />
            </ItemContainer>
          </AndroidDeviceButtonsContainer>
        </div>
      ))}
    </>
  )
}

export default AndroidDeviceHelp
