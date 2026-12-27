import { CLEAR_TINT, createGlass, type GlassMaterial } from "./glass";
import { hexToRgb } from "./theme";

/** Spring towards the finger while it drags, and towards the chosen tab after it lets go. Per second, squared for stiffness. */
const FOLLOW = { stiffness: 850, damping: 48 };
const SETTLE = { stiffness: 420, damping: 31 };
/** The lens's shape follows its speed on a spring of its own, so it eases back to rest instead of stopping dead. */
const GEL = { stiffness: 480, damping: 28 };
const SPRING_STEP_MS = 4;
/** After a pause the first frame would otherwise count the whole pause as movement. */
const MAX_FRAME_MS = 32;
/** Speed, in tabs per second, to stretch of the lens. */
const STRETCH_PER_SPEED = 0.03;
const MAX_STRETCH = 0.28;
const MAX_SQUASH = 0.06;
/** Once let go, the lens starts to flatten this close to its tab, in tabs, and slides the rest of the way flattening. */
const FLATTEN_WITHIN = 0.5;
/** How much larger a label is drawn under the lifted lens. */
const LABEL_GROWTH = 0.14;
/** A quick tap still shows the lens this long, as on iOS, so the eye can follow it across. */
const MIN_LIFT_MS = 290;
/** Thin enough that the rim bends the labels it crosses but never shows a second copy of the one in the middle. */
const LENS_SCALE = 0.3;
/** Size of the bar and page seen through a lifted lens: smaller, so the bar's edges show inside it, as on iOS. */
const SEEN_THROUGH = 0.86;

export type Motion = { x: number; v: number };

/** Moves x towards target on a damped spring for elapsedMs, in small fixed steps so frame rate does not change it. */
export function springStep({ x, v }: Motion, target: number, spring: typeof SETTLE, elapsedMs: number): Motion {
  if (!(elapsedMs >= 0 && [x, v, target].every(Number.isFinite))) throw new RangeError(`springStep: bad input ${x}, ${v}, ${target}, ${elapsedMs}`);
  let left = Math.min(elapsedMs, MAX_FRAME_MS);
  while (left > 0) {
    const dt = Math.min(left, SPRING_STEP_MS) / 1000;
    v += (spring.stiffness * (target - x) - spring.damping * v) * dt;
    x += v * dt;
    left -= SPRING_STEP_MS;
  }
  return { x, v };
}

function shapePath(shape: Element): Path2D {
  const number = (name: string) => Number(shape.getAttribute(name) ?? 0);
  switch (shape.tagName) {
    case "path":
      return new Path2D(shape.getAttribute("d") ?? "");
    case "circle": {
      const path = new Path2D();
      path.arc(number("cx"), number("cy"), number("r"), 0, 2 * Math.PI);
      return path;
    }
    case "rect": {
      const path = new Path2D();
      path.roundRect(number("x"), number("y"), number("width"), number("height"), number("rx"));
      return path;
    }
    default:
      throw new Error(`lens: cannot draw <${shape.tagName}> from an icon`);
  }
}

/** How far to move a lens so that it reaches no further past the ends of its bar than past the top and bottom. */
export function endCorrection(lens: DOMRectReadOnly, bar: DOMRectReadOnly): number {
  const margin = (lens.height - bar.height) / 2;
  return Math.max(0, bar.left - margin - lens.left) + Math.min(0, bar.right + margin - lens.right);
}

export type Lens = {
  /** Draws the lens over what the surface below has just drawn. Returns whether it is still moving. */
  draw(below: HTMLCanvasElement, dpr: number, material: GlassMaterial, elapsedMs: number): boolean;
};

/**
 * Turns the selection of a .segments bar into a lens: pressing lifts it off the bar, it follows the finger, and on
 * release it springs to the nearest tab. The labels are HTML, which a shader cannot bend, so the lens has a canvas of
 * its own above them and paints their selected look into it. Null where WebGL2 is unavailable.
 */
export function createLens(bar: HTMLElement, refresh: () => void): Lens | null {
  const indicator = bar.querySelector<HTMLElement>(".indicator");
  const labels = [...bar.querySelectorAll("label")];
  const radios = labels.map((l) => l.querySelector("input"));
  if (!indicator || labels.length === 0) throw new Error("lens: a .segments bar needs an .indicator and labels");

  const canvas = document.createElement("canvas");
  canvas.className = "lens-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const composite = document.createElement("canvas");
  composite.width = composite.height = 1;
  const ctx = composite.getContext("2d");
  if (!ctx) throw new Error("lens: 2D canvas context unavailable");
  const renderer = createGlass(canvas, composite, { overlay: true });
  if (!renderer) return null;
  bar.append(canvas);
  bar.classList.add("has-lens");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  /** The checked tab, or where the lens already is while none is checked. */
  const chosen = () => {
    const i = radios.findIndex((r) => r?.checked);
    return i < 0 ? target : i;
  };
  let target = 0;
  let motion: Motion = { x: chosen(), v: 0 };
  let shape: Motion = { x: 0, v: 0 };
  let liftedAt = 0;
  const lift = () => {
    if (!bar.classList.contains("lifted")) liftedAt = performance.now();
    bar.classList.add("lifted");
  };
  const last = labels.length - 1;
  let pointer: number | null = null;

  const follow = (e: PointerEvent) => {
    const first = labels[0]?.getBoundingClientRect();
    if (!first || first.width === 0) return;
    const at = (e.clientX - first.left) / first.width - 0.5;
    target = Math.min(last, Math.max(0, at));
    refresh();
  };
  const settle = () => {
    pointer = null;
    target = chosen();
    refresh();
  };
  bar.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pointer = e.pointerId;
    bar.setPointerCapture(e.pointerId);
    lift();
    bar.classList.add("by-pointer");
    follow(e);
  });
  bar.addEventListener("pointermove", (e) => {
    if (e.pointerId === pointer) follow(e);
  });
  bar.addEventListener("pointerup", (e) => {
    if (e.pointerId !== pointer) return;
    const radio = radios[Math.min(labels.length - 1, Math.max(0, Math.round(target)))];
    // The bar captured the pointer, so the browser's own click lands on the bar and not on a label.
    radio?.focus({ preventScroll: true });
    radio?.click();
    settle();
  });
  bar.addEventListener("pointercancel", (e) => {
    if (e.pointerId === pointer) settle();
  });
  bar.addEventListener("keydown", () => bar.classList.remove("by-pointer"));
  bar.addEventListener("change", () => {
    if (!reducedMotion.matches) lift();
    settle();
  });

  const paintLabel = (label: HTMLElement, origin: DOMRect, dpr: number, lifted: number, color: string) => {
    const whole = label.getBoundingClientRect();
    const grown = 1 + LABEL_GROWTH * lifted;
    ctx.save();
    ctx.translate((whole.left + whole.width / 2 - origin.left) * dpr, (whole.top + whole.height / 2 - origin.top) * dpr);
    ctx.scale(grown, grown);
    ctx.translate(-(whole.left + whole.width / 2 - origin.left) * dpr, -(whole.top + whole.height / 2 - origin.top) * dpr);
    ctx.strokeStyle = ctx.fillStyle = color;
    const svg = label.querySelector("svg");
    const symbol = document.querySelector(svg?.querySelector("use")?.getAttribute("href") ?? ":not(*)");
    if (svg && symbol) {
      const box = svg.getBoundingClientRect();
      const scale = (box.width / 24) * dpr;
      ctx.save();
      ctx.translate((box.left + box.width / 2 - origin.left) * dpr, (box.top + box.height / 2 - origin.top) * dpr);
      ctx.scale(scale, scale);
      ctx.translate(-12, -12);
      ctx.lineWidth = 1.75;
      ctx.lineCap = ctx.lineJoin = "round";
      for (const shape of symbol.children) {
        const path = shapePath(shape);
        ctx.fill(path);
        ctx.stroke(path);
      }
      ctx.restore();
    }
    const text = label.querySelector("span");
    if (!text) throw new Error("lens: a .segments label needs its text in a span");
    const box = text.getBoundingClientRect();
    const style = getComputedStyle(text);
    const size = parseFloat(style.fontSize) * (box.width / Math.max(1, text.offsetWidth)) * dpr;
    ctx.font = `600 ${size}px ${style.fontFamily}`;
    ctx.textAlign = "center";
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText("x");
    ctx.fillText(text.textContent ?? "", (box.left + box.width / 2 - origin.left) * dpr, (box.top + box.height / 2 - origin.top) * dpr + (up - down) / 2);
    ctx.restore();
  };

  return {
    draw(below, dpr, material, elapsedMs) {
      // Script and form resets check radios without an event.
      if (pointer === null) target = chosen();
      const spring = pointer === null ? SETTLE : FOLLOW;
      motion = reducedMotion.matches ? { x: pointer === null ? target : Math.round(target), v: 0 } : springStep(motion, target, spring, elapsedMs);
      const pull = reducedMotion.matches ? 0 : Math.min(MAX_STRETCH, Math.abs(motion.v) * STRETCH_PER_SPEED);
      shape = reducedMotion.matches ? { x: 0, v: 0 } : springStep(shape, pull, GEL, elapsedMs);
      const travelling = Math.abs(motion.x - target) > 0.004 || Math.abs(motion.v) > 0.04;
      if (!travelling) motion = { x: target, v: 0 };
      const wobbling = Math.abs(shape.x - pull) > 0.003 || Math.abs(shape.v) > 0.03;
      if (!travelling && !wobbling) shape = { x: 0, v: 0 };
      const moving = travelling || wobbling || bar.classList.contains("lifted");
      if (pointer === null && Math.abs(motion.x - target) <= FLATTEN_WITHIN && performance.now() - liftedAt >= MIN_LIFT_MS) bar.classList.remove("lifted");
      indicator.style.setProperty("--x", motion.x.toFixed(4));
      indicator.style.setProperty("--stretch", Math.min(MAX_STRETCH, Math.max(-MAX_SQUASH, shape.x)).toFixed(4));

      const correction = endCorrection(indicator.getBoundingClientRect(), bar.getBoundingClientRect());
      indicator.style.setProperty("--x", (motion.x + correction / indicator.offsetWidth).toFixed(4));

      const style = getComputedStyle(indicator);
      const lift = Math.min(1, Math.max(0, Number(style.getPropertyValue("--lens")) || 0));
      const visible = lift > 0 && !reducedMotion.matches;
      bar.classList.toggle("lensing", visible);
      if (!visible) return moving;

      const origin = canvas.getBoundingClientRect();
      const belowBox = below.getBoundingClientRect();
      const w = Math.round(origin.width * dpr);
      const h = Math.round(origin.height * dpr);
      if (w === 0 || h === 0) return moving;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      composite.width = w;
      composite.height = h;
      const box = indicator.getBoundingClientRect();
      const shrink = 1 + (SEEN_THROUGH - 1) * lift;
      // The same number of pixels off each side, so the band inside the rim is as wide at the ends as above and below.
      const shrinkX = 1 - ((1 - shrink) * box.height) / box.width;
      const centre = { x: (box.left + box.width / 2 - origin.left) * dpr, y: (box.top + box.height / 2 - origin.top) * dpr };
      ctx.setTransform(shrinkX, 0, 0, shrink, centre.x * (1 - shrinkX), centre.y * (1 - shrink));
      ctx.drawImage(below, (belowBox.left - origin.left) * dpr, (belowBox.top - origin.top) * dpr);
      ctx.resetTransform();
      const color = style.getPropertyValue("--chosen").trim();
      for (const label of labels) paintLabel(label, origin, dpr, lift, color);
      renderer.setBackground(composite);

      const [r, g, b] = hexToRgb(style.getPropertyValue("--tint").trim());
      const amount = Number(style.getPropertyValue("--tint-amount"));
      const lens = {
        x: box.left - origin.left,
        y: box.top - origin.top,
        w: box.width,
        h: box.height,
        radius: box.height / 2,
        scale: LENS_SCALE,
        tint: [r, g, b, amount + (CLEAR_TINT[3] - amount) * lift] as const,
        clarity: 1,
        presence: lift,
        zoom: 1,
      };
      renderer.render({ ...material, blur: 0 }, [lens], { x: 0, y: 0, strength: 0 });
      return moving;
    },
  };
}
