interface ReactotronTheme {
  fontFamily: string
  background: string
  backgroundDarker: string
  backgroundHighlight: string
  backgroundLight: string
  backgroundLighter: string
  backgroundSubtleDark: string
  backgroundSubtleLight: string
  bold: string
  chrome: string
  chromeLine: string
  constant: string
  foreground: string
  foregroundDark: string
  foregroundLight: string
  glow: string
  heading: string
  highlight: string
  keyword: string
  line: string
  modalOverlay: string
  string: string
  subtleLine: string
  support: string
  tag: string
  tagComplement: string
  warning: string
}

const colorSchemes = ["dark", "light"] as const

type ColorScheme = (typeof colorSchemes)[number]

const themes: Record<ColorScheme, ReactotronTheme> = {
  // Dark theme aligned with Google's Material dark system: a #202124 surface with
  // layered elevation greys, Google-grey text at Material emphasis levels, and the
  // Google accent set (blue/green/red/yellow/purple/cyan) for syntax so keys and
  // values stay legible on the dark surface.
  dark: {
    fontFamily:
      '"Fira Code", "SF Mono", "Consolas", "Segoe UI", "Roboto", "-apple-system", "Helvetica Neue", sans-serif',
    background: "#202124", // Google dark surface
    backgroundDarker: "#17181a", // inputs / recessed panels
    backgroundHighlight: "#35363a", // hover / selection
    backgroundLight: "#e8eaed", // bright chip surface (dark text sits on this)
    backgroundLighter: "#292a2d", // elevated cards
    backgroundSubtleDark: "#1b1c1e",
    backgroundSubtleLight: "#26272a",
    bold: "#f1f3f4", // emphasized text → brightest neutral
    chrome: "#292a2d",
    chromeLine: "#3c4043", // Google grey 800 divider
    constant: "#fdd663", // numbers → Google yellow
    foreground: "#e8eaed", // primary text → Google grey 200
    foregroundDark: "#9aa0a6", // secondary text → Google grey 500
    foregroundLight: "#f1f3f4",
    glow: "hsla(0, 0%, 0%, 0.5)",
    heading: "#8ab4f8", // keys / headings → Google blue
    highlight: "#80868b", // muted labels / copy chip → Google grey 600
    keyword: "#c58af9", // booleans / keywords → Google purple
    line: "#3c4043",
    modalOverlay: "hsla(0, 0%, 5%, 0.9)",
    string: "#81c995", // strings → Google green
    subtleLine: "#303134",
    support: "#78d9ec", // cyan accent
    tag: "#f28b82", // null / undefined / tags → Google red
    tagComplement: "hsl(3, 55%, 24%)",
    warning: "#f9ab00", // amber
  },
  light: {
    fontFamily:
      '"Fira Code", "SF Mono", "Consolas", "Segoe UI", "Roboto", "-apple-system", "Helvetica Neue", sans-serif',
    background: "#ffffff",
    backgroundDarker: "hsl(0, 0%, 90%)",
    backgroundHighlight: "#f0f0f0",
    backgroundLight: "#f9f9f9",
    backgroundLighter: "#e6e6e6",
    backgroundSubtleDark: "hsl(0, 0%, 95%)",
    backgroundSubtleLight: "hsl(0, 0%, 97%)",
    bold: "#222222",
    chrome: "hsl(0, 0%, 90%)",
    chromeLine: "hsl(0, 0%, 85%)",
    constant: "#d17d00",
    foreground: "#333333",
    foregroundDark: "#555555",
    foregroundLight: "#666666",
    glow: "hsla(0, 0%, 90%, 0.8)",
    heading: "#4b5f85",
    highlight: "hsl(210, 10%, 70%)",
    keyword: "#9b0000",
    line: "hsl(204, 4.8%, 95%)",
    modalOverlay: "hsla(0, 0%, 100%, 0.95)",
    string: "#718c00",
    subtleLine: "hsl(204, 4.8%, 90%)",
    support: "#597ab8",
    tag: "#d9484f",
    tagComplement: "hsl(13.7, 57.7%, 45%)",
    warning: "#b35900",
  },
}

export { themes }
export type { ColorScheme, ReactotronTheme }
