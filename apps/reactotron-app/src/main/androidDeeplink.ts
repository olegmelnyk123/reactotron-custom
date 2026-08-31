// Pure helpers for opening an Android deep link over adb. Kept free of electron /
// child_process imports so the parsing and target-selection logic — where the
// bugs hide — is unit-testable in jsdom. The IPC glue in deeplink.ts wires these
// to the resolved adb binary.

// Parse `adb devices` stdout into the serials that are actually usable. adb
// prints a "List of devices attached" header, optional daemon-startup chatter,
// then one "<serial>\t<state>" line per target. Only `device` state is ready;
// `offline` / `unauthorized` can't receive an intent.
export const parseAdbDevices = (output: string): string[] =>
  (output || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /\tdevice$/.test(line) || /\sdevice$/.test(line))
    .map((line) => line.split(/\s+/)[0])
    .filter(Boolean)

export interface AndroidTarget {
  serial?: string
  error?: string
}

// The Deep Link tab has no device picker, so the main process picks the target.
// One attached device is the common case; zero or many need a clear message
// rather than adb's opaque "more than one device/emulator".
export const selectAndroidTarget = (serials: string[]): AndroidTarget => {
  if (serials.length === 0) {
    return { error: "No Android device or emulator is connected (adb devices found none)." }
  }
  if (serials.length > 1) {
    return {
      error:
        `More than one Android target is attached (${serials.join(", ")}). ` +
        "Disconnect the extras (or stop the emulator) so only the intended device remains.",
    }
  }
  return { serial: serials[0] }
}

// `adb shell` hands the url to the *device's* shell, where `&`, `?`, `$`, `;` … are
// metacharacters. An unquoted `&` (common in deep links: `?screen=x&source=DP`) makes
// the device shell background the command at the `&` and drop the rest of the query
// string — the app then receives a truncated link and can't route it. Single-quote
// the whole url so the device shell passes it through literally; an embedded single
// quote is closed, backslash-escaped, and reopened (`'\''`). Mirrors how uri-scheme
// escapes the url.
export const quoteForDeviceShell = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

// `am start -a VIEW -d <url>` launches whichever activity has an intent-filter for
// the url's scheme. This mirrors what `npx uri-scheme open <url> --android` issues —
// no -S/-W. No force-stop: when the reactotron window has focus the app is
// backgrounded on the device, so am start brings it forward and it handles the link.
export const buildAmStartArgs = (serial: string, url: string): string[] => [
  "-s",
  serial,
  "shell",
  "am",
  "start",
  "-a",
  "android.intent.action.VIEW",
  "-d",
  quoteForDeviceShell(url),
]

export interface AmStartResult {
  ok: boolean
  message: string
}

// `am start` reports failure in-band: it still exits 0 but prints "Error:" /
// "unable to resolve Intent" / "No Activity found" when nothing handles the url.
// Treat an explicit `Status: ok`, or a Start with no error, as success.
export const interpretAmStartOutput = (output: string): AmStartResult => {
  const text = (output || "").trim()
  const hasError = /error|unable to resolve|no activity found/i.test(text)
  const ok = !hasError && /Status:\s*ok/i.test(text)
    ? true
    : !hasError && /Starting:/i.test(text)
  return { ok: !!ok, message: text || (ok ? "Opened on Android." : "adb returned no output.") }
}
