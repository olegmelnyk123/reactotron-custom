// A `launchctl list` row: "<pid or -> <status> UIKitApplication:<bundle id>[<hash>]...".
const APP_ROW = /^(\S+)\s+\S+\s+UIKitApplication:([^[\s]+)\[/

// Bundle ids of running third-party apps on a simulator, from
// `simctl spawn <udid> launchctl list`. iOS doesn't say which one is on screen.
export const parseRunningSimulatorApps = (output: string): string[] => {
  const apps: string[] = []
  for (const line of (output || "").split("\n")) {
    const match = APP_ROW.exec(line.trim())
    if (!match) continue
    const [, pid, bundleId] = match
    if (pid === "-" || bundleId.startsWith("com.apple.")) continue
    if (!apps.includes(bundleId)) apps.push(bundleId)
  }
  return apps
}
