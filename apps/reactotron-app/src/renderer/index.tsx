import "v8-compile-cache"
import React from "react"
import { createRoot } from "react-dom/client"
import { ReactotronAppProvider } from "reactotron-core-ui"

import "./global.css"

import App from "./App"
import { resetStorageOnVersionChange } from "./storageVersion"

// Wipe persisted state on a version change / fresh install BEFORE React mounts,
// so no component reads a stale (possibly poison) value on this launch.
resetStorageOnVersionChange()

const root = createRoot(document.getElementById("app"))
root.render(
  <ReactotronAppProvider>
    <App />
  </ReactotronAppProvider>
)

// accept it like it's hot
if ((module as any).hot) {
  ;(module as any).hot.accept()
}
