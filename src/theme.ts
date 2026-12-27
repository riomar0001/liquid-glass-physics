export type ThemePref = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

/** A preference read back from storage. Anything this page did not write means "follow the system". */
export function parseThemePref(raw: string | null): ThemePref {
  return raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
}

export function resolveTheme(pref: ThemePref, systemPrefersDark: boolean): Theme {
  switch (pref) {
    case "light":
    case "dark":
      return pref;
    case "system":
      return systemPrefersDark ? "dark" : "light";
    default:
      throw new Error(`resolveTheme: unknown preference ${String(pref satisfies never)}`);
  }
}

/** The #rrggbb colours of the pictures behind the controls, and the light along their edges. */
export type Bench = { colors: readonly [string, ...string[]]; crest: string };
export type PlotColors = {
  paper: string;
  ink: string;
  soft: string;
  rule: string;
  cobalt: string;
  teal: string;
  magenta: string;
};
export type BackdropColors = { bench: string; grid: string; gridStrong: string; text: string; blobAlpha: number };
/** Colours drawn on canvas or in the shader, which CSS custom properties cannot reach. */
export type Scene = {
  plot: PlotColors;
  backdrop: BackdropColors;
  bench: Bench;
  sky: readonly [number, number, number];
};

export const SCENES: Record<Theme, Scene> = {
  light: {
    plot: {
      paper: "#ffffff",
      ink: "#14212b",
      soft: "#4a5a66",
      rule: "#dbe2e8",
      cobalt: "#2d5bd7",
      teal: "#16806d",
      magenta: "#b0336b",
    },
    backdrop: {
      bench: "#e9eef2",
      grid: "rgba(20, 33, 43, 0.16)",
      gridStrong: "rgba(20, 33, 43, 0.32)",
      text: "rgba(20, 33, 43, 0.78)",
      blobAlpha: 0.85,
    },
    bench: { colors: ["#e9efff", "#b7ccfb", "#bde4ee", "#dbd3f9", "#cddbfd"], crest: "rgba(255, 255, 255, 0.55)" },
    sky: [0.93, 0.95, 0.97],
  },
  dark: {
    plot: {
      paper: "#151c21",
      ink: "#e6edf2",
      soft: "#a3b3bf",
      rule: "#2c3a44",
      cobalt: "#8aa8ff",
      teal: "#4fd1b5",
      magenta: "#f07ab0",
    },
    backdrop: {
      bench: "#121a1f",
      grid: "rgba(230, 237, 242, 0.10)",
      gridStrong: "rgba(230, 237, 242, 0.22)",
      text: "rgba(230, 237, 242, 0.82)",
      blobAlpha: 0.7,
    },
    bench: { colors: ["#10162b", "#1d3178", "#0f4251", "#35296e", "#161f49"], crest: "rgba(255, 255, 255, 0.08)" },
    // A dim room above the screen, so the flat top reflects dark instead of a bright sky.
    sky: [0.11, 0.13, 0.16],
  },
};

/** Channels of a #rrggbb colour, 0–1. Also takes #rgb, which the CSS minifier writes where it can. */
export function hexToRgb(hex: string): [number, number, number] {
  const long = hex.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, "#$1$1$2$2$3$3");
  if (!/^#[0-9a-f]{6}$/i.test(long)) throw new RangeError(`hexToRgb: expected #rrggbb or #rgb, got "${hex}"`);
  return [1, 3, 5].map((i) => parseInt(long.slice(i, i + 2), 16) / 255) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two #rrggbb colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
