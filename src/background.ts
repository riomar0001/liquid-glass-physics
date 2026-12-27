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
export function drawBackground(canvas: HTMLCanvasElement, width: number, height: number, dpr: number, colors: BackdropColors): void {
  if (!(width > 0 && height > 0 && dpr > 0)) throw new RangeError(`drawBackground: bad size ${width}×${height} @${dpr}`);
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("drawBackground: 2D canvas context unavailable");

  ctx.fillStyle = colors.bench;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const span = Math.max(canvas.width, canvas.height);
  for (const b of BLOBS) {
    const g = ctx.createRadialGradient(b.x * canvas.width, b.y * canvas.height, 0, b.x * canvas.width, b.y * canvas.height, b.r * span);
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

/** A softly lit grey bench with a faint grid, quiet enough to read text on, behind the glass controls and components. */
export function drawBench(canvas: HTMLCanvasElement, dpr: number, bench: Bench): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("drawBench: 2D canvas context unavailable");
  const { width, height } = canvas;
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, bench.near);
  g.addColorStop(0.55, bench.mid);
  g.addColorStop(1, bench.far);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = bench.grid;
  const cell = 48 * dpr;
  const line = Math.max(1, Math.round(dpr * 0.75));
  for (let x = cell / 2; x < width; x += cell) ctx.fillRect(Math.round(x), 0, line, height);
  for (let y = cell / 2; y < height; y += cell) ctx.fillRect(0, Math.round(y), width, line);
}
