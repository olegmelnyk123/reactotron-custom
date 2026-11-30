import { parseRunningSimulatorApps } from "./iosRunningApps"

describe("parseRunningSimulatorApps", () => {
  it("returns running non-Apple app bundle ids", () => {
    const out = `81345	0	UIKitApplication:com.example.app[167e][rb-legacy]
80474	0	UIKitApplication:com.apple.Spotlight[b1a8][rb-legacy]
80786	0	UIKitApplication:com.apple.mobilecal[e2f0][rb-legacy]`
    expect(parseRunningSimulatorApps(out)).toEqual(["com.example.app"])
  })

  it("skips jobs that are loaded but not running (PID '-')", () => {
    const out = `-	0	UIKitApplication:com.example.stopped[aaaa][rb-legacy]
123	0	UIKitApplication:com.example.live[bbbb][rb-legacy]`
    expect(parseRunningSimulatorApps(out)).toEqual(["com.example.live"])
  })

  it("lists several third-party apps once each", () => {
    const out = `1	0	UIKitApplication:com.example.one[aaaa][rb-legacy]
2	0	UIKitApplication:org.example.two[bbbb]
3	0	UIKitApplication:com.example.one[cccc][rb-legacy]`
    expect(parseRunningSimulatorApps(out)).toEqual(["com.example.one", "org.example.two"])
  })

  it("ignores non-app launchd jobs and empty output", () => {
    expect(parseRunningSimulatorApps("55	0	com.apple.backboardd\n")).toEqual([])
    expect(parseRunningSimulatorApps("")).toEqual([])
  })
})
