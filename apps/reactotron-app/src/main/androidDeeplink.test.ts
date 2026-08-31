import {
  parseAdbDevices,
  selectAndroidTarget,
  buildAmStartArgs,
  interpretAmStartOutput,
  quoteForDeviceShell,
} from "./androidDeeplink"

describe("parseAdbDevices", () => {
  it("returns serials of targets in the `device` state", () => {
    const out = ["List of devices attached", "emulator-5554\tdevice", "R58N12345\tdevice", ""].join(
      "\n",
    )
    expect(parseAdbDevices(out)).toEqual(["emulator-5554", "R58N12345"])
  })

  it("excludes offline and unauthorized targets", () => {
    const out = [
      "List of devices attached",
      "R58N12345\tdevice",
      "emulator-5554\toffline",
      "ZY223\tunauthorized",
    ].join("\n")
    expect(parseAdbDevices(out)).toEqual(["R58N12345"])
  })

  it("ignores the header and adb daemon chatter", () => {
    const out = [
      "* daemon not running; starting now at tcp:5037",
      "* daemon started successfully",
      "List of devices attached",
      "R58N12345\tdevice",
    ].join("\n")
    expect(parseAdbDevices(out)).toEqual(["R58N12345"])
  })

  it("returns an empty list when nothing is attached", () => {
    expect(parseAdbDevices("List of devices attached\n\n")).toEqual([])
  })
})

describe("selectAndroidTarget", () => {
  it("errors when no device is attached", () => {
    const result = selectAndroidTarget([])
    expect(result.serial).toBeUndefined()
    expect(result.error).toMatch(/no android/i)
  })

  it("selects the sole attached target", () => {
    expect(selectAndroidTarget(["R58N12345"])).toEqual({ serial: "R58N12345" })
  })

  it("errors and lists serials when several are attached", () => {
    const result = selectAndroidTarget(["R58N12345", "emulator-5554"])
    expect(result.serial).toBeUndefined()
    expect(result.error).toContain("R58N12345")
    expect(result.error).toContain("emulator-5554")
  })
})

describe("quoteForDeviceShell", () => {
  it("single-quotes the value so device-shell metacharacters survive", () => {
    // The `&` is the one that bites: unquoted, the device shell backgrounds the
    // command at `&` and drops the rest of the query string.
    expect(quoteForDeviceShell("https://x.co/a?screen=withdrawal&source=DP")).toBe(
      "'https://x.co/a?screen=withdrawal&source=DP'",
    )
  })

  it("escapes embedded single quotes by closing, escaping, and reopening", () => {
    expect(quoteForDeviceShell("myapp://x?q=a'b")).toBe("'myapp://x?q=a'\\''b'")
  })
})

describe("buildAmStartArgs", () => {
  // Plain VIEW intent (no -S/-W), matching `npx uri-scheme open <url> --android`.
  // The url is quoted for the device shell so `&` and friends reach the app intact.
  it("targets the serial and passes the url as a shell-quoted VIEW intent", () => {
    expect(buildAmStartArgs("R58N12345", "https://x.co/a?screen=w&source=DP")).toEqual([
      "-s",
      "R58N12345",
      "shell",
      "am",
      "start",
      "-a",
      "android.intent.action.VIEW",
      "-d",
      "'https://x.co/a?screen=w&source=DP'",
    ])
  })
})

describe("interpretAmStartOutput", () => {
  it("treats a `Status: ok` block as success", () => {
    const out = "Starting: Intent { act=android.intent.action.VIEW dat=myapp://home }\nStatus: ok"
    expect(interpretAmStartOutput(out).ok).toBe(true)
  })

  it("treats an unresolved-intent error as failure", () => {
    const out =
      "Starting: Intent { act=android.intent.action.VIEW dat=myapp://home }\n" +
      "Error: Activity not started, unable to resolve Intent"
    expect(interpretAmStartOutput(out).ok).toBe(false)
  })

  it("treats `No Activity found to handle Intent` as failure", () => {
    const out = "Error: Activity not started, unable to resolve Intent\nNo Activity found to handle Intent"
    expect(interpretAmStartOutput(out).ok).toBe(false)
  })
})
