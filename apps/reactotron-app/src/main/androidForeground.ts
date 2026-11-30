// Matches the "u<user> <package>/<activity>" part of an ActivityRecord{...} or Window{...} entry.
const RECORD_PACKAGE = /\bu\d+\s+([A-Za-z][\w]*(?:\.[\w]+)+)\//

const RESUMED_LINE = /(topResumedActivity|mResumedActivity|ResumedActivity)\s*[:=]/
const FOCUS_LINE = /mCurrentFocus\s*=/

const firstPackage = (lines: string[], marker: RegExp): string | null => {
  for (const line of lines) {
    if (!marker.test(line)) continue
    const match = RECORD_PACKAGE.exec(line)
    if (match) return match[1]
  }
  return null
}

// Extracts the foreground app's package from `dumpsys activity activities` and/or
// `dumpsys window` output: the resumed activity wins, window focus is the fallback.
export const parseForegroundPackage = (output: string): string | null => {
  const lines = (output || "").split("\n")
  return firstPackage(lines, RESUMED_LINE) ?? firstPackage(lines, FOCUS_LINE)
}
