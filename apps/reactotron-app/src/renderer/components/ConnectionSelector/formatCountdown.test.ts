import { formatCountdown } from "./formatCountdown"

describe("formatCountdown", () => {
  it("formats remaining milliseconds as m:ss", () => {
    expect(formatCountdown(0)).toBe("0:00")
    expect(formatCountdown(59_000)).toBe("0:59")
    expect(formatCountdown(60_000)).toBe("1:00")
    expect(formatCountdown(65_000)).toBe("1:05")
    expect(formatCountdown(5 * 60_000)).toBe("5:00")
  })

  it("rounds up so it only shows 0:00 at true zero", () => {
    // 4500ms of remaining time should read 0:05, not 0:04 — the device still has
    // time before eviction.
    expect(formatCountdown(4_500)).toBe("0:05")
  })

  it("never goes negative", () => {
    expect(formatCountdown(-1000)).toBe("0:00")
  })
})
