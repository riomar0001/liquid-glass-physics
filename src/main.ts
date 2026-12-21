import { drawBackground } from "./background";
import { createGlass, type GlassState } from "./glass";

const KEY_STEP = 8;
const KEY_STEP_LARGE = 32;
const PANEL_RADIUS = 44;

function byId<T extends HTMLElement>(id: string, type: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) throw new Error(`main: #${id} missing or not a ${type.name}`);
  return el;
}

const stage = byId("stage", HTMLElement);
const canvas = byId("glass", HTMLCanvasElement);
const panelEl = byId("panel", HTMLDivElement);
const message = byId("stage-message", HTMLParagraphElement);

const state: GlassState = {
  panel: { x: 0, y: 0, w: 360, h: 200, radius: PANEL_RADIUS },
  n: 1.5,
  thickness: 26,
  bezel: 22,
  blur: 4,
  snell: true,
  fresnel: true,
  light: { x: -1, y: -1 },
};

function clampPanel(): void {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  state.panel.w = Math.min(360, Math.max(160, w - 32));
  state.panel.h = Math.min(200, Math.max(120, h - 32));
  state.panel.x = Math.min(Math.max(0, state.panel.x), Math.max(0, w - state.panel.w));
  state.panel.y = Math.min(Math.max(0, state.panel.y), Math.max(0, h - state.panel.h));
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
let frame = 0;

function scheduleRender(): void {
  placePanelEl();
  if (!renderer || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    renderer?.render(state);
  });
}

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(stage.clientWidth * dpr);
  canvas.height = Math.round(stage.clientHeight * dpr);
  drawBackground(background, canvas.width, canvas.height, dpr);
  renderer?.setBackground(background);
  clampPanel();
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
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    movePanel(...move);
  });
}

function wireLight(): void {
  stage.addEventListener("pointermove", (e) => {
    const rect = stage.getBoundingClientRect();
    const { x, y, w, h } = state.panel;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const clamp = (v: number) => Math.max(-3, Math.min(3, v));
    state.light = { x: clamp((e.clientX - rect.left - cx) / (w / 2)), y: clamp((e.clientY - rect.top - cy) / (h / 2)) };
    scheduleRender();
  });
}

async function start(): Promise<void> {
  // The background sets formulas in STIX Two; drawing before it loads would bake in the fallback face.
  await document.fonts.ready;
  resize();
  renderer = createGlass(canvas, background);
  if (!renderer) {
    message.hidden = false;
    panelEl.hidden = true;
  }
  state.panel.x = (stage.clientWidth - state.panel.w) / 2;
  state.panel.y = (stage.clientHeight - state.panel.h) / 2;
  clampPanel();

  wireDrag();
  wireLight();
  new ResizeObserver(resize).observe(stage);
  scheduleRender();
}

void start();
