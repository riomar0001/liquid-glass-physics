import type { BackdropColors } from "./theme";

export const BLOBS = [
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
export function drawBackground(canvas: HTMLCanvasElement, width: number, height: number, dpr: number, colors: BackdropColors, lines: readonly string[] = LINES): void {
  if (!(width > 0 && height > 0 && dpr > 0)) throw new RangeError(`drawBackground: bad size ${width}×${height} @${dpr}`);
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("drawBackground: 2D canvas context unavailable");

  ctx.fillStyle = colors.bench;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Capped by the short side, so on a tall narrow canvas the colours stay apart instead of mixing to grey.
  const span = Math.min(Math.max(canvas.width, canvas.height), 1.4 * Math.min(canvas.width, canvas.height));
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

  if (lines.length === 0) return;
  ctx.fillStyle = colors.text;
  ctx.textBaseline = "alphabetic";
  const size = Math.round(cell * 2.2);
  ctx.font = `500 ${size}px "Geist", system-ui, sans-serif`;
  for (let row = 0, y = cell * 4; y < canvas.height; row++, y += cell * 5) {
    const text = lines[row % lines.length] ?? "";
    ctx.fillText(text, cell * (1 + (row % 2) * 6), y);
  }
}
