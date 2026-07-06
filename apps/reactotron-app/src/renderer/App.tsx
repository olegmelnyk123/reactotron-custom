import React from "react"
import { HashRouter as Router, Route, Routes } from "react-router-dom"
import styled from "styled-components"

import SideBar from "./components/SideBar"
import Footer from "./components/Footer"
import RootContextProvider from "./contexts"
import RootModals from "./RootModals"

import Home from "./pages/home"
import Timeline from "./pages/timeline"
import StateBrowser from "./pages/state/StateBrowser"
import Subscriptions from "./pages/state/Subscriptions"
import Snapshots from "./pages/state/Snapshots"
import Overlay from "./pages/reactNative/Overlay"
import CustomCommands from "./pages/customCommands"
import Network from "./pages/loggers/Network"
import Mobx from "./pages/loggers/Mobx"
import Analytics from "./pages/loggers/Analytics"
import Fcm from "./pages/tools/Fcm"
import DeepLink from "./pages/tools/DeepLink"
import Help from "./pages/help"

const AppContainer = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  background-color: ${(props) => props.theme.background};
`

const TopSection = styled.div`
  overflow: hidden;
  display: flex;
  flex-grow: 1;
  flex-direction: row;
`

const MainContainer = styled.div`
  display: flex;
  flex-direction: row;
  flex: 1;
`

function App() {
  return (
    <Router>
      <RootContextProvider>
        <AppContainer>
          <TopSection>
            <SideBar />

            <MainContainer>
              <Routes>
                {/* Home */}
                <Route path="/" element={<Home />} />

                {/* Timeline */}
                <Route path="/timeline" element={<Timeline />} />

                {/* State */}
                <Route path="/state/stores" element={<StateBrowser />} />
                <Route path="/state/subscriptions" element={<Subscriptions />} />
                <Route path="/state/snapshots" element={<Snapshots />} />

                {/* React Native */}
                <Route path="/native/overlay" element={<Overlay />} />

                {/* Loggers — one tab per app logger */}
                <Route path="/loggers/network" element={<Network />} />
                <Route path="/loggers/mobx" element={<Mobx />} />
                <Route path="/loggers/analytics" element={<Analytics />} />

                {/* Custom Commands */}
                <Route path="/customCommands" element={<CustomCommands />} />

                {/* Tools */}
                <Route path="/tools/fcm" element={<Fcm />} />
                <Route path="/tools/deeplink" element={<DeepLink />} />

                {/* Help */}
                <Route path="/help" element={<Help />} />
              </Routes>
            </MainContainer>
          </TopSection>
          <Footer />
        </AppContainer>
        <RootModals />
      </RootContextProvider>
    </Router>
  )
}

export default App
