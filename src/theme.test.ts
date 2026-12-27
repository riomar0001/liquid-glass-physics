import { BLOBS } from "./background";
import css from "./style.css?raw";
import { contrastRatio, hexToRgb, parseThemePref, resolveTheme, SCENES, type Theme } from "./theme";

test("a stored preference is read only from the allowed values", () => {
  expect(parseThemePref("light")).toBe("light");
  expect(parseThemePref("dark")).toBe("dark");
  expect(parseThemePref("system")).toBe("system");
});

test("a missing or unknown stored preference follows the system", () => {
  expect(parseThemePref(null)).toBe("system");
  expect(parseThemePref("Dark")).toBe("system");
  expect(parseThemePref("<script>")).toBe("system");
});

test("system follows the device setting; light and dark override it", () => {
  expect(resolveTheme("system", true)).toBe("dark");
  expect(resolveTheme("system", false)).toBe("light");
  expect(resolveTheme("light", true)).toBe("light");
  expect(resolveTheme("dark", false)).toBe("dark");
});

test("contrast ratio matches the WCAG reference values", () => {
  expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 6);
  expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 6);
  expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
});

test("contrast rejects colours that are not #rrggbb", () => {
  expect(() => contrastRatio("red", "#ffffff")).toThrow(RangeError);
  expect(() => contrastRatio("#fff", "#ffffff")).toThrow(RangeError);
});

/** Custom properties declared in the first rule block that starts with selector. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no ${selector} block in style.css`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}

const PAGE: Record<Theme, Record<string, string>> = { light: tokens(":root"), dark: tokens(':root[data-theme="dark"]') };
const PARTS: Record<Theme, Record<string, string>> = { light: tokens(".parts"), dark: tokens(':root[data-theme="dark"] .parts') };

function mix(over: number[], alpha: number, under: number[]): string {
  return "#" + over.map((c, i) => Math.round(c * alpha + (under[i] ?? Number.NaN) * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

describe.each(["light", "dark"] as const)("%s theme", (theme) => {
  const t = PAGE[theme];

  test.each(["ink", "ink-soft", "cobalt", "pass", "fail"])("--%s text meets WCAG AA (4.5:1) on paper and surface", (name) => {
    for (const bg of ["paper", "surface"]) {
      expect(contrastRatio(t[name] ?? "missing", t[bg] ?? "missing")).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("text on the glass controls meets 4.5:1 at the centre of every colour field", () => {
    const { bench, blobAlpha } = SCENES[theme].partsBackdrop;
    const under = hexToRgb(bench).map((c) => c * 255);
    for (const blob of BLOBS) {
      const bg = mix(blob.color.split(",").map(Number), blobAlpha, under);
      for (const text of [t.ink, PARTS[theme]["ink-soft"]]) expect(contrastRatio(text ?? "missing", bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("plot text meets 4.5:1 and plot lines meet 3:1 on the plot background", () => {
    const p = SCENES[theme].plot;
    for (const c of [p.ink, p.soft]) expect(contrastRatio(c, p.paper)).toBeGreaterThanOrEqual(4.5);
    for (const c of [p.cobalt, p.teal, p.magenta]) expect(contrastRatio(c, p.paper)).toBeGreaterThanOrEqual(3);
  });

  test("the plot background is the page's surface colour", () => {
    expect(SCENES[theme].plot.paper.toLowerCase()).toBe(t.surface?.toLowerCase());
  });
});
