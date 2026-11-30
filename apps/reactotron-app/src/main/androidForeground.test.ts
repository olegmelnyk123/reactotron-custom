import { parseForegroundPackage } from "./androidForeground"

describe("parseForegroundPackage", () => {
  it("reads topResumedActivity (Android 10+)", () => {
    const out = `    topResumedActivity=ActivityRecord{8368932 u0 com.investments.dev/com.investments.MainActivity t888}
  ResumedActivity: ActivityRecord{8368932 u0 com.investments.dev/com.investments.MainActivity t888}`
    expect(parseForegroundPackage(out)).toBe("com.investments.dev")
  })

  it("reads mResumedActivity (older Android)", () => {
    const out = `    mResumedActivity: ActivityRecord{2b1c3d4 u0 com.example.app/.MainActivity t12}`
    expect(parseForegroundPackage(out)).toBe("com.example.app")
  })

  it("falls back to mCurrentFocus and skips null entries", () => {
    const out = `  mCurrentFocus=null
  mFocusedApp=null
  mCurrentFocus=Window{b54a734 u0 com.android.chrome/org.chromium.chrome.browser.ChromeTabbedActivity}`
    expect(parseForegroundPackage(out)).toBe("com.android.chrome")
  })

  it("prefers the resumed activity over window focus", () => {
    const out = `  mCurrentFocus=Window{1 u0 com.android.systemui/com.android.systemui.Status}
    topResumedActivity=ActivityRecord{2 u0 com.example.app/.Main t3}`
    expect(parseForegroundPackage(out)).toBe("com.example.app")
  })

  it("returns null when nothing is in the foreground", () => {
    expect(parseForegroundPackage("  mCurrentFocus=null\n  mFocusedApp=null")).toBeNull()
    expect(parseForegroundPackage("")).toBeNull()
  })
})
