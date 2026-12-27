import { drawBackground, drawBench, isBenchPattern, type BenchPattern } from "./background";
import { runChecks } from "./checks";
import { CLEAR_TINT, createGlass, type GlassMaterial, type GlassPanel } from "./glass";
import { DEFAULT_LIGHT_ANGLE, lightFromAngle, lightFromTilt, tiltStartMode } from "./light";
import { wireGallery } from "./gallery";
import { trackGlow } from "./glow";
import { typesetMath } from "./math";
import { fresnel } from "./physics";
import { fitShape, isShapeName, scaleShape, SHAPES, type ShapeName } from "./shape";
import { drawPoppies } from "./poppy";
import { drawFresnelPlot, drawShiftPlot } from "./plots";
import { createSurface, type GlassSurface } from "./surface";
import { wireSwitches } from "./switch";
import { parseThemePref, resolveTheme, SCENES, THEME_STORAGE_KEY, type Theme, type ThemePref } from "./theme";

const KEY_STEP = 8;
const KEY_STEP_LARGE = 32;
/** How long to wait for a first motion reading before telling the reader the device sends none. */
const TILT_TIMEOUT_MS = 1500;

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) throw new Error(`main: #${id} missing or not a ${type.name}`);
  return el;
}

function readNumber(input: HTMLInputElement): number {
  const v = Number(input.value);
  if (!Number.isFinite(v)) throw new RangeError(`main: #${input.id} holds a non-number "${input.value}"`);
  return v;
}

function radiosNamed(name: string): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];
}

const stage = byId("stage", HTMLElement);
const canvas = byId("glass", HTMLCanvasElement);
const panelEl = byId("panel", HTMLDivElement);
const message = byId("stage-message", HTMLParagraphElement);
const form = byId("controls", HTMLFormElement);
const gallery = byId("gallery", HTMLElement);
const media = byId("media", HTMLElement);
const sizeInput = byId("size", HTMLInputElement);
const sizeOut = byId("size-out", HTMLOutputElement);
const inputs = {
  snell: byId("snell", HTMLInputElement),
  fresnel: byId("fresnel", HTMLInputElement),
  n: byId("n", HTMLInputElement),
  dispersion: byId("dispersion", HTMLInputElement),
  thickness: byId("thickness", HTMLInputElement),
  bezel: byId("bezel", HTMLInputElement),
  blur: byId("blur", HTMLInputElement),
  light: byId("light", HTMLInputElement),
  lightDensity: byId("light-density", HTMLInputElement),
};
const outputs = {
  n: byId("n-out", HTMLOutputElement),
  dispersion: byId("dispersion-out", HTMLOutputElement),
  thickness: byId("thickness-out", HTMLOutputElement),
  bezel: byId("bezel-out", HTMLOutputElement),
  blur: byId("blur-out", HTMLOutputElement),
  light: byId("light-out", HTMLOutputElement),
  lightDensity: byId("light-density-out", HTMLOutputElement),
};
const tiltGroup = byId("tilt-group", HTMLDivElement);
const tiltButton = byId("tilt", HTMLButtonElement);
const tiltStatus = byId("tilt-status", HTMLParagraphElement);
const readoutN = byId("readout-n", HTMLSpanElement);
const readoutR = byId("readout-r", HTMLSpanElement);
const shiftPlot = byId("shift-plot", HTMLCanvasElement);
const fresnelPlot = byId("fresnel-plot", HTMLCanvasElement);
const patternRadios = radiosNamed("background");
const materialRadios = radiosNamed("material");
const shapeRadios = radiosNamed("shape");
const themeRadios = radiosNamed("theme");
let shapeName: ShapeName = "rectangle";

const state: GlassMaterial & { panel: GlassPanel } = {
  panel: { x: 0, y: 0, ...SHAPES.rectangle, scale: 1, tint: CLEAR_TINT, clarity: 0, presence: 1, zoom: 1 },
  n: 1.5,
  dispersion: 0.05,
  thickness: 56,
  bezel: 44,
  blur: 4,
  snell: true,
  fresnel: true,
  light: lightFromAngle(DEFAULT_LIGHT_ANGLE),
  lightDensity: 1,
  sky: SCENES.light.sky,
};

function chosenPattern(): BenchPattern {
  const value = patternRadios.find((r) => r.checked)?.value ?? "";
  if (!isBenchPattern(value)) throw new Error(`main: no known background selected ("${value}")`);
  return value;
}

function renderChecks(): void {
  const body = byId("checks-body", HTMLTableSectionElement);
  body.replaceChildren(
    ...runChecks().map((c) => {
      const row = document.createElement("tr");
      const cells = [
        [c.name, "", ""],
        [c.formula, "formula", "Formula"],
        [c.expected, "num", "Expected"],
        [c.actual, "num", "Result"],
      ] as const;
      for (const [text, cls, label] of cells) {
        const td = document.createElement("td");
        td.textContent = text;
        if (cls) td.className = cls;
        if (label) td.dataset.label = label;
        row.append(td);
      }
      const status = document.createElement("td");
      status.className = `status ${c.pass ? "pass" : "fail"}`;
      status.textContent = c.pass ? "Pass" : "Fail";
      row.append(status);
      return row;
    }),
  );
}

function clampPanel(): void {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const sized = scaleShape(SHAPES[shapeName], readNumber(sizeInput) / 100);
  const fit = fitShape(sized, Math.max(1, w - 32), Math.max(1, h - 32));
  state.panel.w = fit.w;
  state.panel.h = fit.h;
  state.panel.radius = fit.radius;
  state.panel.x = Math.min(Math.max(0, state.panel.x), Math.max(0, w - state.panel.w));
  state.panel.y = Math.min(Math.max(0, state.panel.y), Math.max(0, h - state.panel.h));
}

/** Applies the chosen shape and size, keeping the glass centred where it was. */
function reshape(): void {
  const cx = state.panel.x + state.panel.w / 2;
  const cy = state.panel.y + state.panel.h / 2;
  const checked = shapeRadios.find((r) => r.checked);
  if (!checked || !isShapeName(checked.value)) throw new Error(`main: no known shape selected (${checked?.value})`);
  shapeName = checked.value;
  const percent = readNumber(sizeInput);
  sizeOut.value = `${percent}%`;
  gallery.style.setProperty("--size", String(percent / 100));
  clampPanel();
  state.panel.x = cx - state.panel.w / 2;
  state.panel.y = cy - state.panel.h / 2;
  clampPanel();
  scheduleRender();
}

function placePanelEl(): void {
  const { x, y, w, h, radius } = state.panel;
  panelEl.style.transform = `translate(${x}px, ${y}px)`;
  panelEl.style.width = `${w}px`;
  panelEl.style.height = `${h}px`;
  panelEl.style.borderRadius = `${radius}px`;
}

const background = document.createElement("canvas");
let renderer: ReturnType<typeof createGlass> = null;
let surfaces: GlassSurface[] = [];
let frame = 0;
const stageGlow = trackGlow(stage, scheduleRender);

function scheduleRender(): void {
  placePanelEl();
  for (const s of surfaces) s.refresh();
  if (!renderer || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    renderer?.render(state, [state.panel], stageGlow());
    if (stage.getAnimations().length > 0) scheduleRender();
  });
}

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(stage.clientWidth * dpr);
  canvas.height = Math.round(stage.clientHeight * dpr);
  drawBackground(background, canvas.width, canvas.height, dpr, SCENES[theme].backdrop);
  renderer?.setBackground(background);
  clampPanel();
  scheduleRender();
}

function updateFromInputs(): void {
  state.snell = inputs.snell.checked;
  state.fresnel = inputs.fresnel.checked;
  state.n = readNumber(inputs.n);
  state.dispersion = readNumber(inputs.dispersion);
  state.thickness = readNumber(inputs.thickness);
  state.bezel = readNumber(inputs.bezel);
  state.blur = readNumber(inputs.blur);
  state.lightDensity = readNumber(inputs.lightDensity) / 100;
  if (!tiltActive) state.light = lightFromAngle(readNumber(inputs.light));
  outputs.light.value = tiltActive ? "Phone tilt" : `${readNumber(inputs.light)}°`;
  outputs.lightDensity.value = `${readNumber(inputs.lightDensity)}%`;
  outputs.n.value = state.n.toFixed(2);
  outputs.dispersion.value = state.dispersion.toFixed(3);
  outputs.thickness.value = `${state.thickness} px`;
  outputs.bezel.value = `${state.bezel} px`;
  outputs.blur.value = `${state.blur} px`;
  readoutN.textContent = `n = ${state.n.toFixed(2)}`;
  readoutR.textContent = `R₀ = ${(fresnel(1, 1, state.n).r * 100).toFixed(1)}%`;
  for (const r of materialRadios) r.checked = Number(r.value) === state.n;
  drawPlots();
  scheduleRender();
}

function movePanel(dx: number, dy: number): void {
  state.panel.x += dx;
  state.panel.y += dy;
  clampPanel();
  scheduleRender();
}

function wireDrag(): void {
  let last: { x: number; y: number } | null = null;
  panelEl.addEventListener("pointerdown", (e) => {
    panelEl.setPointerCapture(e.pointerId);
    panelEl.classList.add("dragging");
    last = { x: e.clientX, y: e.clientY };
  });
  panelEl.addEventListener("pointermove", (e) => {
    if (!last) return;
    movePanel(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
  });
  const end = () => {
    last = null;
    panelEl.classList.remove("dragging");
  };
  panelEl.addEventListener("pointerup", end);
  panelEl.addEventListener("pointercancel", end);
  panelEl.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    movePanel(...move);
  });
}

let tiltActive = false;
let tiltReading = false;
let tiltTimer = 0;

function onOrientation(e: DeviceOrientationEvent): void {
  const light = lightFromTilt(e.beta, e.gamma);
  if (!light) return;
  tiltReading = true;
  state.light = light;
  scheduleRender();
}

function setTilt(on: boolean, status: string): void {
  tiltActive = on;
  tiltButton.setAttribute("aria-pressed", String(on));
  inputs.light.disabled = on;
  tiltStatus.textContent = status;
  window.clearTimeout(tiltTimer);
  window.removeEventListener("deviceorientation", onOrientation);
  if (on) {
    tiltReading = false;
    window.addEventListener("deviceorientation", onOrientation);
    tiltTimer = window.setTimeout(() => {
      if (!tiltReading) setTilt(false, "This device sends no motion readings. Use the light angle slider instead.");
    }, TILT_TIMEOUT_MS);
  }
  updateFromInputs();
}

type OrientationPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

/** Phones only: a fixed room light seen through a tilting screen. */
function wireTilt(): void {
  const hasMotionEvents = "DeviceOrientationEvent" in window;
  const requestPermission = hasMotionEvents
    ? (DeviceOrientationEvent as unknown as OrientationPermission).requestPermission
    : undefined;
  const mode = tiltStartMode({
    hasMotionEvents,
    touchScreen: window.matchMedia("(pointer: coarse)").matches,
    needsPermission: typeof requestPermission === "function",
  });
  if (mode === "off") return;
  tiltGroup.hidden = false;
  if (mode === "auto")
    setTilt(true, "The light follows your phone's tilt. Tap the button to set it with the slider instead.");
  tiltButton.addEventListener("click", async () => {
    if (tiltActive) {
      setTilt(false, "");
      return;
    }
    if (requestPermission) {
      try {
        if ((await requestPermission.call(DeviceOrientationEvent)) !== "granted") {
          setTilt(
            false,
            "Motion access is off. Allow motion access for this site in your browser settings, then try again.",
          );
          return;
        }
      } catch (err) {
        console.warn("[tilt] motion permission request failed:", err);
        setTilt(false, "This browser could not ask for motion access. Use the light angle slider instead.");
        return;
      }
    }
    setTilt(true, "Tilt your phone to move the light.");
  });
}

function drawPlots(): void {
  drawShiftPlot(shiftPlot, state.bezel, state.thickness, state.n, SCENES[theme].plot);
  drawFresnelPlot(fresnelPlot, state.n, SCENES[theme].plot);
}

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
let themePref: ThemePref = readThemePref();
let theme: Theme = resolveTheme(themePref, darkQuery.matches);

function readThemePref(): ThemePref {
  try {
    return parseThemePref(localStorage.getItem(THEME_STORAGE_KEY));
  } catch (err) {
    // Storage can be blocked (private modes, strict cookie settings); the page then follows the system.
    if (!(err instanceof DOMException)) throw err;
    return "system";
  }
}

function saveThemePref(pref: ThemePref): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch (err) {
    // Without storage the choice still applies; it is only forgotten on reload.
    if (!(err instanceof DOMException)) throw err;
    console.warn("[theme] could not save the theme choice:", err.message);
  }
}

/** Brings the page, the theme radios and the glass's reflected sky in line with the preference. */
function syncTheme(): void {
  theme = resolveTheme(themePref, darkQuery.matches);
  document.documentElement.dataset.theme = theme;
  for (const radio of themeRadios) radio.checked = radio.value === themePref;
  state.sky = SCENES[theme].sky;
}

/** Recolours everything, the canvases included. */
function applyTheme(): void {
  syncTheme();
  resize();
  drawPlots();
}

function wireTheme(): void {
  for (const radio of themeRadios) {
    radio.addEventListener("change", () => {
      themePref = parseThemePref(radio.value);
      saveThemePref(themePref);
      applyTheme();
    });
  }
  darkQuery.addEventListener("change", () => {
    if (themePref === "system") applyTheme();
  });
}

async function start(): Promise<void> {
  typesetMath(document);
  syncTheme();
  wireTheme();
  renderChecks();
  // The background sets formulas in Geist; drawing before it loads would bake in the fallback face.
  await document.fonts.ready;
  resize();
  renderer = createGlass(canvas, background);
  if (!renderer) {
    message.hidden = false;
    panelEl.hidden = true;
  }
  wireGallery(gallery);
  wireSwitches(form);
  wireSwitches(gallery);
  const bench = () => {
    const pattern = chosenPattern();
    return {
      material: state,
      key: `${theme} ${pattern}`,
      paint: (c: HTMLCanvasElement, dpr: number) => drawBench(c, dpr, SCENES[theme].bench, pattern),
    };
  };
  for (const radio of patternRadios) radio.addEventListener("change", scheduleRender);
  const poppies = () => {
    const seconds = Number(media.dataset.seconds);
    return { material: state, key: String(seconds), paint: (c: HTMLCanvasElement) => drawPoppies(c, seconds) };
  };
  surfaces = [createSurface(form, bench), createSurface(gallery, bench), createSurface(media, poppies)].filter(
    (s) => s !== null,
  );
  state.panel.x = (stage.clientWidth - state.panel.w) / 2;
  state.panel.y = (stage.clientHeight - state.panel.h) / 2;
  clampPanel();

  for (const input of Object.values(inputs)) input.addEventListener("input", updateFromInputs);
  for (const radio of materialRadios) {
    radio.addEventListener("change", () => {
      inputs.n.value = radio.value;
      updateFromInputs();
    });
  }
  for (const radio of shapeRadios) radio.addEventListener("change", reshape);
  sizeInput.addEventListener("input", reshape);
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("reset", () => {
    // The reset event fires before the browser restores the default values.
    window.setTimeout(() => {
      if (tiltActive) setTilt(false, "");
      reshape();
      updateFromInputs();
    });
  });
  wireDrag();
  wireTilt();
  new ResizeObserver(() => {
    resize();
    drawPlots();
  }).observe(stage);
  updateFromInputs();
}

void start();
