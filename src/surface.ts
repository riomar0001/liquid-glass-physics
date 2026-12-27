import { createGlass, type GlassMaterial, type GlassPanel } from "./glass";
import { trackGlow } from "./glow";
import { createLens } from "./lens";
import { SHAPES } from "./shape";
import { hexToRgb } from "./theme";

/** Parts this tall get the full thickness and bezel; shorter ones scale both down and stay the same object. */
const FULL_SCALE_HEIGHT = SHAPES.capsule.h;
/** Small parts show less of the backdrop, so they blur it less for the same look. */
const PART_BLUR = 0.5;
/** Past 2× the extra pixels cost memory and do not show, and tall phone layouts would near the texture size limit. */
const MAX_DPR = 2;
/** Range thumb size in em; .glassy input[type="range"] in style.css sizes the real, transparent thumb to match. */
const THUMB = { w: 2.25, h: 1.5 };
/** How much a fully lifted range thumb grows; style.css scales the real thumb's shadow by the same amount. */
const LIFT_GROWTH = 0.6;
const RANGE_TRACK_HEIGHT = 0.4;
const HUES = Array.from({ length: 13 }, (_, i) => `hsl(${i * 30} 85% 52%)`);
/** Time for the back of a moving thumb to catch up with its front, and the most it may stretch meanwhile. */
const GEL_CATCH_UP_MS = 70;
const GEL_MAX = 0.4;
/** A tapped switch turns to a clear lens, crosses and turns solid again within this time, a little slower than iOS. */
const SWITCH_TRAVEL_MS = 500;

/** What the glass is made of now, and the picture behind it; key changes whenever paint would draw something new. */
export type SurfaceScene = {
  material: GlassMaterial;
  key: string;
  paint(canvas: HTMLCanvasElement, dpr: number): void;
};
export type GlassSurface = { refresh(): void };

type Rect = { x: number; y: number; w: number; h: number };
type Track = Rect & { radius: number; colors: readonly string[] };

export function partScale(w: number, h: number): number {
  if (!(w > 0 && h > 0)) throw new RangeError(`partScale: size must be positive, got ${w}×${h}`);
  return Math.min(1, Math.min(w, h) / FULL_SCALE_HEIGHT);
}

/** Centre of a range thumb from the input's left edge, placed as browsers place it: the thumb never overhangs. */
export function thumbCentre(value: number, min: number, max: number, width: number, thumbWidth: number): number {
  if (!(max > min && value >= min && value <= max))
    throw new RangeError(`thumbCentre: ${value} is outside ${min}–${max}`);
  return thumbWidth / 2 + ((value - min) / (max - min)) * (width - thumbWidth);
}

/** Moves the trailing edge towards the leading one and returns it with the stretch between them, 0 at rest. */
export function gelStep(
  trailing: number,
  leading: number,
  elapsedMs: number,
  size: number,
): { trailing: number; stretch: number } {
  if (!(elapsedMs >= 0 && size > 0)) throw new RangeError(`gelStep: bad elapsed ${elapsedMs} or size ${size}`);
  const next = leading + (trailing - leading) * Math.exp(-elapsedMs / GEL_CATCH_UP_MS);
  const gap = Math.abs(leading - next);
  return gap < 0.1 ? { trailing: leading, stretch: 0 } : { trailing: next, stretch: Math.min(GEL_MAX, gap / size) };
}

function readFraction(style: CSSStyleDeclaration, name: string, fallback: number): number {
  const text = style.getPropertyValue(name).trim();
  if (text === "") return fallback;
  const value = Number(text);
  if (!Number.isFinite(value)) throw new RangeError(`surface: ${name} is not a number: "${text}"`);
  // Springs overshoot their ends, so a fraction in motion can briefly pass 0 or 1.
  return Math.min(1, Math.max(0, value));
}

/** Everything about a piece of glass but its place, from its CSS. Lifting it clears it; --lit fills it with light. */
function readFinish(
  style: CSSStyleDeclaration,
): Pick<GlassPanel, "tint" | "clarity" | "presence" | "zoom"> & { lift: number } {
  const lift = readFraction(style, "--lift", 0);
  const lit = readFraction(style, "--lit", 0);
  const amount = readFraction(style, "--tint-amount", 0) * (1 - lift);
  const [r, g, b] = hexToRgb(style.getPropertyValue("--tint").trim()).map((c) => c + (1 - c) * lit) as [
    number,
    number,
    number,
  ];
  return {
    lift,
    tint: [r, g, b, amount + (1 - amount) * lit],
    clarity: Math.max(lift, readFraction(style, "--clarity", 0)),
    presence: readFraction(style, "--presence", 1),
    zoom: 1 + (readFraction(style, "--seen-through", 1) - 1) * lift,
  };
}

/**
 * Draws every [data-glass] element and range thumb inside host as glass, on one canvas behind the real controls.
 * [data-track] elements and range tracks are painted into the backdrop, so the glass above bends them.
 * Keep glass and tracks out of [data-glass] parents: glass on glass clutters, and the parent would blur a track.
 * A .parts element nested in host is a surface of its own and is skipped.
 * Returns null where WebGL2 is unavailable; the controls then keep their plain CSS look.
 */
export function createSurface(host: HTMLElement, scene: () => SurfaceScene): GlassSurface | null {
  const canvas = document.createElement("canvas");
  canvas.className = "surface-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const base = document.createElement("canvas");
  const backdrop = document.createElement("canvas");
  const ctx = backdrop.getContext("2d");
  if (!ctx) throw new Error("surface: 2D canvas context unavailable");
  backdrop.width = backdrop.height = 1;

  const renderer = createGlass(canvas, backdrop);
  if (!renderer) return null;
  host.prepend(canvas);
  host.classList.add("glassy");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let baseKey = "";
  let backdropKey = "";
  let frame = 0;
  let onScreen = true;
  let drawnAt = performance.now();
  const trailing = new WeakMap<Element, number>();

  const refresh = () => {
    if (frame || !onScreen) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };
  const glow = trackGlow(host, refresh);
  const lenses = [...host.querySelectorAll<HTMLElement>(".segments")]
    .map((bar) => createLens(bar, refresh))
    .filter((l) => l !== null);

  /** How far a thumb is stretched along its track in this frame. */
  const gel = (el: HTMLElement, centre: number, size: number, elapsedMs: number): number => {
    const before = trailing.get(el);
    if (before === undefined || reducedMotion.matches) {
      trailing.set(el, centre);
      return 0;
    }
    const step = gelStep(before, centre, elapsedMs, size);
    trailing.set(el, step.trailing);
    if (step.stretch > 0) refresh();
    return step.stretch;
  };

  const collectParts = (origin: DOMRect, elapsedMs: number): { tracks: Track[]; panels: GlassPanel[] } => {
    const tracks: Track[] = [];
    const panels: GlassPanel[] = [];
    for (const el of host.querySelectorAll<HTMLElement>(
      '[data-glass], [data-track], input[type="range"]:not(.scrubber)',
    )) {
      if (el.closest(".parts") !== host) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const style = getComputedStyle(el);
      const rect = { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };

      if (el instanceof HTMLInputElement && el.type === "range") {
        const { lift, ...finish } = readFinish(style);
        const em = parseFloat(style.fontSize);
        const rest = { w: THUMB.w * em, h: THUMB.h * em };
        const centre = thumbCentre(Number(el.value), Number(el.min), Number(el.max), rect.w, rest.w);
        const stretch = gel(el, centre, rest.w, elapsedMs);
        el.style.setProperty("--gel", stretch.toFixed(3));
        const w = rest.w * (1 + LIFT_GROWTH * lift) * (1 + stretch);
        const h = rest.h * (1 + LIFT_GROWTH * lift) * (1 - stretch / 2);
        const isHue = el.dataset.hue !== undefined;
        const trackH = RANGE_TRACK_HEIGHT * em * (isHue ? 2 : 1);
        const track = { x: rect.x, y: rect.y + (rect.h - trackH) / 2, h: trackH, radius: trackH / 2 };
        if (isHue) {
          tracks.push({ ...track, w: rect.w, colors: HUES });
        } else {
          tracks.push({ ...track, w: rect.w, colors: [style.getPropertyValue("--track")] });
          tracks.push({ ...track, w: centre, colors: [style.getPropertyValue("--fill")] });
        }
        panels.push({
          x: rect.x + centre - w / 2,
          y: rect.y + (rect.h - h) / 2,
          w,
          h,
          radius: h / 2,
          scale: partScale(w, h),
          ...finish,
        });
        continue;
      }

      const radius = parseFloat(style.borderTopLeftRadius) * (el.offsetWidth > 0 ? rect.w / el.offsetWidth : 1);
      if (el.hasAttribute("data-track")) {
        tracks.push({ ...rect, radius: Math.min(radius, rect.h / 2), colors: [style.getPropertyValue("--track")] });
        continue;
      }
      const { lift: _, ...finish } = readFinish(style);
      panels.push({ ...rect, radius, scale: partScale(rect.w, rect.h), ...finish });
    }
    return { tracks, panels };
  };

  const draw = () => {
    const { material, key, paint } = scene();
    const now = performance.now();
    const elapsedMs = now - drawnAt;
    drawnAt = now;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (w === 0 || h === 0) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const { tracks, panels } = collectParts(canvas.getBoundingClientRect(), elapsedMs);
    const nextBase = `${w}×${h}@${dpr} ${key}`;
    if (nextBase !== baseKey) {
      base.width = backdrop.width = w;
      base.height = backdrop.height = h;
      paint(base, dpr);
      baseKey = nextBase;
    }
    const nextBackdrop = baseKey + JSON.stringify(tracks);
    if (nextBackdrop !== backdropKey) {
      ctx.drawImage(base, 0, 0);
      for (const t of tracks) {
        const fill = ctx.createLinearGradient(t.x * dpr, 0, (t.x + t.w) * dpr, 0);
        t.colors.forEach((c, i) => fill.addColorStop(t.colors.length === 1 ? 0 : i / (t.colors.length - 1), c));
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(t.x * dpr, t.y * dpr, t.w * dpr, t.h * dpr, t.radius * dpr);
        ctx.fill();
      }
      renderer.setBackground(backdrop);
      backdropKey = nextBackdrop;
    }
    renderer.render({ ...material, blur: material.blur * PART_BLUR }, panels, glow());
    // Straight after the render: the browser may drop the WebGL picture once this frame is over.
    for (const lens of lenses) if (lens.draw(canvas, dpr, material, elapsedMs)) refresh();
    if (host.getAnimations({ subtree: true }).some((a) => a.playState === "running")) refresh();
  };

  host.addEventListener("change", (e) => {
    if (!(e.target instanceof HTMLInputElement) || reducedMotion.matches) return;
    // A dragged switch is a lens already and only has to turn solid.
    if (e.target.closest("[data-side]")) return;
    const thumb = e.target.parentElement?.querySelector(":scope > .switch-thumb");
    thumb?.animate([{}, { "--lift": 1, offset: 0.3 }, { "--lift": 1, offset: 0.6 }, { "--lift": 0 }], {
      duration: SWITCH_TRAVEL_MS,
      easing: "ease-out",
    });
  });
  for (const type of ["input", "change", "click", "transitionrun", "animationstart"])
    host.addEventListener(type, refresh);
  new ResizeObserver(draw).observe(host);
  new IntersectionObserver(
    ([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      refresh();
    },
    { rootMargin: "200px" },
  ).observe(host);
  return { refresh };
}
