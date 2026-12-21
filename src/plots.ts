import { bezelShift, brewsterAngle, fresnel } from "./physics";

const INK = "#14212b";
const SOFT = "#4a5a66";
const RULE = "#dbe2e8";
const COBALT = "#2d5bd7";
const TEAL = "#16806d";
const MAGENTA = "#b0336b";
const SAMPLES = 180;

type Frame = { ctx: CanvasRenderingContext2D; x: (v: number) => number; y: (v: number) => number; w: number; h: number };

const PAD = { left: 52, right: 16, top: 16, bottom: 40 };

function frame(canvas: HTMLCanvasElement, xMax: number, yMax: number, xLabel: string, yLabel: string, xTicks: number[], yTicks: number[], fmtY: (v: number) => string): Frame {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || canvas.width;
  const cssH = (cssW * 300) / 520;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("plots: 2D canvas context unavailable");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const w = cssW - PAD.left - PAD.right;
  const h = cssH - PAD.top - PAD.bottom;
  const x = (v: number) => PAD.left + (v / xMax) * w;
  const y = (v: number) => PAD.top + h - (v / yMax) * h;

  ctx.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.lineWidth = 1;
  ctx.fillStyle = SOFT;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of yTicks) {
    ctx.strokeStyle = RULE;
    ctx.beginPath();
    ctx.moveTo(PAD.left, y(v));
    ctx.lineTo(PAD.left + w, y(v));
    ctx.stroke();
    ctx.fillText(fmtY(v), PAD.left - 8, y(v));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const v of xTicks) ctx.fillText(String(v), x(v), PAD.top + h + 6);
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(PAD.left, PAD.top);
  ctx.lineTo(PAD.left, PAD.top + h);
  ctx.lineTo(PAD.left + w, PAD.top + h);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillText(xLabel, PAD.left + w / 2, PAD.top + h + 22);
  ctx.save();
  ctx.translate(14, PAD.top + h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(yLabel, 0, -6);
  ctx.restore();
  return { ctx, x, y, w, h };
}

function curve(f: Frame, points: [number, number][], color: string, dash: number[] = []): void {
  f.ctx.strokeStyle = color;
  f.ctx.lineWidth = 2;
  f.ctx.setLineDash(dash);
  f.ctx.beginPath();
  points.forEach(([px, py], i) => (i === 0 ? f.ctx.moveTo(f.x(px), f.y(py)) : f.ctx.lineTo(f.x(px), f.y(py))));
  f.ctx.stroke();
  f.ctx.setLineDash([]);
}

function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const step = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= v) return m * step;
  return 10 * step;
}

export function drawShiftPlot(canvas: HTMLCanvasElement, bezel: number, thickness: number, n: number): void {
  const points: [number, number][] = [];
  for (let k = 0; k <= SAMPLES; k++) points.push([(k / SAMPLES) * 100, bezelShift(k / SAMPLES, bezel, thickness, n)]);
  const peak = Math.max(...points.map(([, s]) => s));
  const yMax = niceMax(peak * 1.1);
  const f = frame(canvas, 100, yMax, "Position across the bezel (% from outer edge)", "Shift (px)", [0, 25, 50, 75, 100], [0, yMax / 2, yMax], (v) => v.toFixed(yMax < 2 ? 1 : 0));
  curve(f, points, COBALT);
}

export function drawFresnelPlot(canvas: HTMLCanvasElement, n: number): void {
  const f = frame(canvas, 90, 1, "Angle of incidence (°)", "Reflectance", [0, 15, 30, 45, 60, 75, 90], [0, 0.25, 0.5, 0.75, 1], (v) => v.toFixed(2));
  const rs: [number, number][] = [];
  const rp: [number, number][] = [];
  const r: [number, number][] = [];
  for (let k = 0; k <= SAMPLES; k++) {
    const a = (k / SAMPLES) * 90;
    const terms = fresnel(Math.max(0, Math.cos((a * Math.PI) / 180)), 1, n);
    rs.push([a, terms.rs]);
    rp.push([a, terms.rp]);
    r.push([a, terms.r]);
  }
  curve(f, rs, TEAL, [6, 4]);
  curve(f, rp, MAGENTA, [2, 3]);
  curve(f, r, COBALT);

  const brewster = (brewsterAngle(1, n) * 180) / Math.PI;
  const { ctx } = f;
  ctx.strokeStyle = SOFT;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(f.x(brewster), f.y(0));
  ctx.lineTo(f.x(brewster), f.y(1));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = SOFT;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`Brewster ${brewster.toFixed(1)}°`, f.x(brewster) + 6, f.y(1) + 4);

  const legend: [string, string][] = [["R (unpolarised)", COBALT], ["Rs", TEAL], ["Rp", MAGENTA]];
  legend.forEach(([label, color], i) => {
    const lx = f.x(4);
    const ly = f.y(0.92) + i * 18;
    ctx.fillStyle = color;
    ctx.fillRect(lx, ly + 5, 14, 3);
    ctx.fillStyle = INK;
    ctx.fillText(label, lx + 20, ly);
  });
}
