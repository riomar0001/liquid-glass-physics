/** Seconds for the flower to sway one way and back. */
const SWAY_PERIOD = 6;

function petal(
  ctx: CanvasRenderingContext2D,
  angle: number,
  length: number,
  width: number,
  from: string,
  to: string,
): void {
  ctx.save();
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, 0, 0, -length);
  g.addColorStop(0, from);
  g.addColorStop(0.45, to);
  g.addColorStop(1, "#ffb21f");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-width, -length * 0.3, -width * 1.05, -length * 0.85, -width * 0.45, -length * 0.98);
  ctx.quadraticCurveTo(-width * 0.1, -length * 1.04, width * 0.12, -length * 0.95);
  ctx.quadraticCurveTo(width * 0.4, -length * 1.06, width * 0.62, -length * 0.9);
  ctx.bezierCurveTo(width * 1.05, -length * 0.7, width * 0.9, -length * 0.25, 0, 0);
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = "rgba(150, 32, 0, 0.16)";
  ctx.lineWidth = length * 0.012;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(i * width * 0.24, -length * 0.5, i * width * 0.21, -length);
    ctx.stroke();
  }
  ctx.restore();
}

function flower(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  x: number,
  y: number,
  size: number,
  lean: number,
): void {
  ctx.strokeStyle = "#5f8a34";
  ctx.lineWidth = size * 0.1;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(rootX, rootY);
  ctx.quadraticCurveTo(rootX, (rootY + y) / 2, x, y);
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  petal(ctx, 0.5, size * 1.02, size * 0.42, "#c23a00", "#f27405");
  petal(ctx, -0.42, size * 1.08, size * 0.42, "#c23a00", "#f58a07");
  petal(ctx, 0.05, size * 1.12, size * 0.4, "#b93200", "#f98f0c");
  petal(ctx, 0.95, size * 0.92, size * 0.44, "#8f1d00", "#d94a02");
  petal(ctx, -0.95, size * 0.95, size * 0.46, "#7d1600", "#cf3f00");
  ctx.restore();
}

/** Poppies against a blue sky: strong edges and colours, so clear glass over them shows how far it bends light. */
export function drawPoppies(canvas: HTMLCanvasElement, seconds: number): void {
  if (!Number.isFinite(seconds)) throw new RangeError(`drawPoppies: time must be finite, got ${seconds}`);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("drawPoppies: 2D canvas context unavailable");
  const { width: w, height: h } = canvas;
  const sky = ctx.createLinearGradient(0, 0, w * 0.2, h);
  sky.addColorStop(0, "#2b659c");
  sky.addColorStop(1, "#86bbdf");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sway = Math.sin((seconds / SWAY_PERIOD) * 2 * Math.PI);
  const drift = Math.sin((seconds / SWAY_PERIOD) * 2 * Math.PI - 0.7);
  for (const [x, y, r, color] of [
    [0.72, 1.0, 0.16, "240, 110, 10"],
    [0.95, 0.94, 0.2, "214, 66, 8"],
    [0.08, 1.02, 0.17, "90, 134, 60"],
  ] as const) {
    const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * h);
    g.addColorStop(0.4, `rgba(${color}, 0.85)`);
    g.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  flower(ctx, w * 0.86, h * 1.05, w * 0.84 + drift * h * 0.03, h * 0.42, h * 0.2, 0.12 + drift * 0.05);
  flower(ctx, w * 0.4, h * 1.05, w * 0.42 + sway * h * 0.09, h * 0.62, h * 0.5, -0.1 + sway * 0.1);
}
