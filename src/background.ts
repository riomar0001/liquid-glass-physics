import type { BackdropColors, Bench } from "./theme";

const BLOBS = [
  { x: 0.18, y: 0.3, r: 0.32, color: "242, 183, 5" },
  { x: 0.72, y: 0.22, r: 0.3, color: "45, 91, 215" },
  { x: 0.55, y: 0.8, r: 0.34, color: "27, 156, 133" },
  { x: 0.9, y: 0.75, r: 0.22, color: "194, 65, 122" },
] as const;
const LINES = ["n₁ sin θ₁ = n₂ sin θ₂", "R = ½ (Rs + Rp)", "θB = atan(n₂ / n₁)", "R₀ = ((n₁ − n₂) / (n₁ + n₂))²"];

/**
 * Graph paper, colour fields and set formulas: the grid and the letters make every bend of light visible.
 * width and height are in device pixels; dpr scales the drawing to match CSS pixels.
 */
export function drawBackground(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
  colors: BackdropColors,
): void {
  if (!(width > 0 && height > 0 && dpr > 0))
    throw new RangeError(`drawBackground: bad size ${width}×${height} @${dpr}`);
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("drawBackground: 2D canvas context unavailable");

  ctx.fillStyle = colors.bench;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const span = Math.max(canvas.width, canvas.height);
  for (const b of BLOBS) {
    const g = ctx.createRadialGradient(
      b.x * canvas.width,
      b.y * canvas.height,
      0,
      b.x * canvas.width,
      b.y * canvas.height,
      b.r * span,
    );
    g.addColorStop(0, `rgba(${b.color}, ${colors.blobAlpha})`);
    g.addColorStop(1, `rgba(${b.color}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const cell = 24 * dpr;
  for (let i = 0, x = 0; x <= canvas.width; i++, x = i * cell) {
    ctx.fillStyle = i % 5 === 0 ? colors.gridStrong : colors.grid;
    ctx.fillRect(Math.round(x), 0, Math.max(1, dpr * (i % 5 === 0 ? 1.25 : 0.75)), canvas.height);
  }
  for (let j = 0, y = 0; y <= canvas.height; j++, y = j * cell) {
    ctx.fillStyle = j % 5 === 0 ? colors.gridStrong : colors.grid;
    ctx.fillRect(0, Math.round(y), canvas.width, Math.max(1, dpr * (j % 5 === 0 ? 1.25 : 0.75)));
  }

  ctx.fillStyle = colors.text;
  ctx.textBaseline = "alphabetic";
  const size = Math.round(cell * 2.2);
  ctx.font = `500 ${size}px "Geist", system-ui, sans-serif`;
  for (let row = 0, y = cell * 4; y < canvas.height; row++, y += cell * 5) {
    const text = LINES[row % LINES.length] ?? "";
    ctx.fillText(text, cell * (1 + (row % 2) * 6), y);
  }
}

type BenchPainter = (ctx: CanvasRenderingContext2D, dpr: number, color: (i: number) => string, bench: Bench) => void;

/** Pictures for behind the glass controls. Each draws only the bench's own colours, which theme.test.ts checks against the text. */
const BENCH_PATTERNS = {
  folds(ctx, dpr, color, { crest }) {
    const { width, height } = ctx.canvas;
    const spacing = 290 * dpr;
    const slope = 0.42;
    const folds = Math.ceil((height + width * slope) / spacing);
    for (let i = 0; i < folds; i++) {
      const wave = (x: number) =>
        (i + 0.55) * spacing -
        x * slope +
        58 * dpr * Math.sin(x / (170 * dpr) + i * 1.9) +
        26 * dpr * Math.sin(x / (83 * dpr) - i * 1.3);
      const edge = new Path2D();
      for (let x = 0; x <= width + 8 * dpr; x += 8 * dpr) edge.lineTo(x, wave(x));
      const fold = new Path2D(edge);
      fold.lineTo(width + 8 * dpr, height);
      fold.lineTo(0, height);
      const g = ctx.createLinearGradient(0, wave(0), width, wave(width) + spacing);
      for (let k = 0; k < 3; k++) g.addColorStop(k / 2, color(i + 1 + k));
      ctx.fillStyle = g;
      ctx.fill(fold);
      ctx.strokeStyle = crest;
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke(edge);
    }
  },
  aurora(ctx, dpr, color) {
    const { width, height } = ctx.canvas;
    const step = 230 * dpr;
    let i = 0;
    for (let y = 0; y < height + step; y += step) {
      for (let x = (i % 2) * step * 0.6; x < width + step; x += step * 1.3) {
        const r = step * 1.15;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color(i + 1));
        g.addColorStop(1, `${color(i + 1)}00`);
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
        i++;
      }
    }
  },
  bubbles(ctx, dpr, color, { crest }) {
    const { width, height } = ctx.canvas;
    const step = 150 * dpr;
    let i = 0;
    for (let y = step * 0.4; y < height + step; y += step) {
      for (let x = step * 0.3; x < width + step; x += step) {
        // Fixed, uneven offsets: the bubbles look scattered but stay put on every redraw.
        const cx = x + step * 0.32 * Math.sin(i * 2.4);
        const cy = y + step * 0.32 * Math.cos(i * 3.7);
        const r = step * (0.24 + 0.2 * Math.abs(Math.sin(i * 1.7)));
        const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
        g.addColorStop(0, color(i + 1));
        g.addColorStop(1, color(i + 2));
        ctx.fillStyle = g;
        ctx.strokeStyle = crest;
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        i++;
      }
    }
  },
  grid(ctx, dpr, color) {
    const { width, height } = ctx.canvas;
    ctx.fillStyle = color(1);
    const cell = 36 * dpr;
    const line = Math.round(2 * dpr);
    for (let x = cell / 2; x < width; x += cell) ctx.fillRect(Math.round(x), 0, line, height);
    for (let y = cell / 2; y < height; y += cell) ctx.fillRect(0, Math.round(y), width, line);
  },
} satisfies Record<string, BenchPainter>;

export type BenchPattern = keyof typeof BENCH_PATTERNS;

export function isBenchPattern(value: string): value is BenchPattern {
  return Object.hasOwn(BENCH_PATTERNS, value);
}

export function drawBench(canvas: HTMLCanvasElement, dpr: number, bench: Bench, pattern: BenchPattern): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("drawBench: 2D canvas context unavailable");
  const { colors } = bench;
  const sheen = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  sheen.addColorStop(0, colors[0]);
  sheen.addColorStop(1, colors[colors.length - 1] ?? colors[0]);
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  BENCH_PATTERNS[pattern](ctx, dpr, (i) => colors[i % colors.length] ?? colors[0], bench);
}
