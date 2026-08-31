import { ReactotronTheme } from "../../themes"

// base16 palette for react-json-tree, derived from the active Reactotron theme so
// keys and values stay readable in BOTH light and dark. Previously a fixed
// "twilight" (dark) palette was used with only strings overridden, so in some
// modes keys/values rendered near-black against the background. Every text-bearing
// base is mapped to a theme token with real contrast in the current scheme.
export const getTreeTheme = (t: ReactotronTheme) => ({
  scheme: "reactotron",
  author: "reactotron",
  tree: { backgroundColor: "transparent", marginTop: -3 },

  base00: "transparent", // background (kept clear so the panel shows through)
  base01: t.backgroundLighter,
  base02: t.backgroundHighlight,
  base03: t.foregroundDark, // arrows, item strings, punctuation guides
  base04: t.foregroundDark,
  base05: t.foreground,
  base06: t.foregroundLight,
  base07: t.foreground, // default text / braces / colons

  base08: t.tag, // null, undefined, symbol, function
  base09: t.constant, // numbers
  base0A: t.warning,
  base0B: t.string, // strings
  base0C: t.support,
  base0D: t.heading, // keys / property labels
  base0E: t.keyword, // booleans
  base0F: t.warning,
})

// Colour for a leaf value, mirroring the base16 mapping above. TreeView uses a
// custom valueRenderer whose <span> react-json-tree does NOT colour, so values
// would otherwise inherit a near-black default in dark mode. This applies the
// right readable token per value type explicitly.
export const treeValueColor = (t: ReactotronTheme, value: unknown): string => {
  if (value === null || value === undefined) return t.tag
  switch (typeof value) {
    case "string":
      return t.string
    case "number":
    case "bigint":
      return t.constant
    case "boolean":
      return t.keyword
    default:
      return t.foreground
  }
}
