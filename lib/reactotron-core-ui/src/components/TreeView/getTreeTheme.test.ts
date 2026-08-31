import { getTreeTheme, treeValueColor } from "./getTreeTheme"
import { themes } from "../../themes"

describe("getTreeTheme", () => {
  it("derives readable colours from the active theme instead of a fixed palette", () => {
    const dark = getTreeTheme(themes.dark)
    // keys/labels, strings, numbers, null/undefined must track the theme so they
    // stay readable — the bug was a hardcoded dark palette that rendered some of
    // these near-black.
    expect(dark.base0D).toBe(themes.dark.heading) // keys
    expect(dark.base0B).toBe(themes.dark.string) // strings
    expect(dark.base09).toBe(themes.dark.constant) // numbers
    expect(dark.base08).toBe(themes.dark.tag) // null/undefined
    expect(dark.base07).toBe(themes.dark.foreground) // default text/punctuation
    expect(dark.base00).toBe("transparent") // no opaque background over the tree
  })

  it("produces a different, light-appropriate palette in light mode", () => {
    const light = getTreeTheme(themes.light)
    expect(light.base0D).toBe(themes.light.heading)
    expect(light.base07).toBe(themes.light.foreground)
    // The two schemes must not collapse to the same text colour.
    expect(light.base07).not.toBe(getTreeTheme(themes.dark).base07)
  })
})

describe("treeValueColor", () => {
  const t = themes.dark

  it("colours each value type from a readable theme token", () => {
    expect(treeValueColor(t, "hello")).toBe(t.string)
    expect(treeValueColor(t, 42)).toBe(t.constant)
    expect(treeValueColor(t, true)).toBe(t.keyword)
    expect(treeValueColor(t, null)).toBe(t.tag)
    expect(treeValueColor(t, undefined)).toBe(t.tag)
  })

  it("falls back to the foreground for objects/arrays and anything else", () => {
    expect(treeValueColor(t, { a: 1 })).toBe(t.foreground)
    expect(treeValueColor(t, [1, 2])).toBe(t.foreground)
  })
})
