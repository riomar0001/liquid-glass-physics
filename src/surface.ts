import { drawBackground } from "./background";
import { createGlass, type GlassMaterial, type GlassPanel } from "./glass";
import { SHAPES } from "./shape";
import { hexToRgb, SCENES, type Theme } from "./theme";

/** Parts this tall get the full thickness and bezel; shorter ones scale both down and stay the same object. */
const FULL_SCALE_HEIGHT = SHAPES.capsule.h;
/** Small parts show less of the backdrop, so they blur it less for the same look. */
const PART_BLUR = 0.5;
/** Past 2× the extra pixels cost memory and do not show, and tall phone layouts would near the texture size limit. */
const MAX_DPR = 2;
/** Range thumb size in em; .glassy input[type="range"] in style.css sizes the real, transparent thumb to match. */
const THUMB = { w: 2.25, h: 1.5 };
const RANGE_TRACK_HEIGHT = 0.4;

export type SurfaceScene = { material: GlassMaterial; theme: Theme };
export type GlassSurface = { refresh(): void };

type Rect = { x: number; y: number; w: number; h: number };
type Track = Rect & { radius: number; color: string };

export function partScale(w: number, h: number): number {
  if (!(w > 0 && h > 0)) throw new RangeError(`partScale: size must be positive, got ${w}×${h}`);
  return Math.min(1, Math.min(w, h) / FULL_SCALE_HEIGHT);
}

/** Centre of a range thumb from the input's left edge, placed as browsers place it: the thumb never overhangs. */
export function thumbCentre(value: number, min: number, max: number, width: number, thumbWidth: number): number {
  if (!(max > min && value >= min && value <= max)) throw new RangeError(`thumbCentre: ${value} is outside ${min}–${max}`);
  return thumbWidth / 2 + ((value - min) / (max - min)) * (width - thumbWidth);
}

function readTint(style: CSSStyleDeclaration): GlassPanel["tint"] {
  const amount = style.getPropertyValue("--tint-amount").trim();
  if (amount === "") throw new Error("surface: a glass part has no --tint-amount");
  return [...hexToRgb(style.getPropertyValue("--tint").trim()), Number(amount)];
}

function collectParts(host: HTMLElement, origin: DOMRect): { tracks: Track[]; panels: GlassPanel[] } {
  const tracks: Track[] = [];
  const panels: GlassPanel[] = [];
  for (const el of host.querySelectorAll<HTMLElement>('[data-glass], [data-track], input[type="range"]:not(.scrubber)')) {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const style = getComputedStyle(el);
    const rect = { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };

    if (el instanceof HTMLInputElement && el.type === "range") {
      const em = parseFloat(style.fontSize);
      const thumb = { w: THUMB.w * em, h: THUMB.h * em };
      const centre = thumbCentre(Number(el.value), Number(el.min), Number(el.max), rect.w, thumb.w);
      const h = RANGE_TRACK_HEIGHT * em;
      const track = { x: rect.x, y: rect.y + (rect.h - h) / 2, h, radius: h / 2 };
      tracks.push({ ...track, w: rect.w, color: style.getPropertyValue("--track") });
      tracks.push({ ...track, w: centre, color: style.getPropertyValue("--fill") });
      panels.push({ x: rect.x + centre - thumb.w / 2, y: rect.y + (rect.h - thumb.h) / 2, ...thumb, radius: thumb.h / 2, scale: partScale(thumb.w, thumb.h), tint: readTint(style) });
      continue;
    }

    const radius = parseFloat(style.borderTopLeftRadius);
    if (el.hasAttribute("data-track")) {
      tracks.push({ ...rect, radius: Math.min(radius, rect.h / 2), color: style.getPropertyValue("--track") });
      continue;
    }
    panels.push({ ...rect, radius, scale: partScale(rect.w, rect.h), tint: readTint(style) });
  }
  return { tracks, panels };
}

/**
 * Draws every [data-glass] element and range thumb inside host as glass, on one canvas behind the real controls.
 * [data-track] elements and range tracks are painted into the backdrop, so the glass above bends them.
 * Keep tracks out of [data-glass] parents: the parent would blur them like the rest of the backdrop.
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

  let baseKey = "";
  let backdropKey = "";
  let frame = 0;

  const draw = () => {
    const { material, theme } = scene();
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (w === 0 || h === 0) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const { tracks, panels } = collectParts(host, canvas.getBoundingClientRect());
    const nextBase = `${w}×${h}@${dpr} ${theme}`;
    if (nextBase !== baseKey) {
      drawBackground(base, w, h, dpr, SCENES[theme].partsBackdrop, []);
      backdrop.width = w;
      backdrop.height = h;
      baseKey = nextBase;
    }
    const nextBackdrop = baseKey + JSON.stringify(tracks);
    if (nextBackdrop !== backdropKey) {
      ctx.drawImage(base, 0, 0);
      for (const t of tracks) {
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.roundRect(t.x * dpr, t.y * dpr, t.w * dpr, t.h * dpr, t.radius * dpr);
        ctx.fill();
      }
      renderer.setBackground(backdrop);
      backdropKey = nextBackdrop;
    }
    renderer.render({ ...material, blur: material.blur * PART_BLUR }, panels);
    if (host.getAnimations({ subtree: true }).length > 0) refresh();
  };

  const refresh = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };

  for (const type of ["input", "change", "click"]) host.addEventListener(type, refresh);
  new ResizeObserver(draw).observe(host);
  return { refresh };
}
