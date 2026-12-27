import { bezelShift, brewsterAngle, fresnel, schlick, snell, traceShift, transmittance } from "./physics";

export type Check = { name: string; formula: string; expected: string; actual: string; pass: boolean };

const deg = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;
const fmt = (x: number) => x.toFixed(4);
const sci = (x: number) => x.toExponential(1);

const N = 1.5;
const BEZEL = 22;
const THICKNESS = 26;
const TIGHT = 1e-9;

function maxOver(count: number, f: (k: number) => number): number {
  let max = 0;
  for (let k = 0; k <= count; k++) max = Math.max(max, f(k));
  return max;
}

export function runChecks(): Check[] {
  const snellError = maxOver(89, (a) => {
    const t = snell(deg(a), 1, N);
    return t === null ? Infinity : Math.abs(Math.sin(deg(a)) - N * Math.sin(t));
  });
  const critical = toDeg(Math.asin(1 / N));
  const r0 = fresnel(1, 1, N).r;
  const brewster = brewsterAngle(1, N);
  const rpAtBrewster = fresnel(Math.cos(brewster), 1, N).rp;
  const grazing = fresnel(1e-6, 1, N).r;
  const energyError = maxOver(90, (a) => {
    const c = Math.max(0, Math.cos(deg(a)));
    return Math.abs(fresnel(c, 1, N).r + transmittance(c, 1, N) - 1);
  });
  const schlickError = maxOver(89, (a) =>
    Math.abs(schlick(Math.cos(deg(a)), 1, N) - fresnel(Math.cos(deg(a)), 1, N).r),
  );
  const traceError = maxOver(100, (k) =>
    Math.abs(bezelShift(k / 100, BEZEL, THICKNESS, N) - traceShift(k / 100, BEZEL, THICKNESS, N)),
  );
  const unitShift = maxOver(100, (k) => Math.abs(bezelShift(k / 100, BEZEL, THICKNESS, 1)));
  const unitReflect = maxOver(90, (a) => fresnel(Math.max(0, Math.cos(deg(a))), 1, 1).r);

  return [
    {
      name: "Snell's law holds at every angle 0–89°",
      formula: "n₁ sin θ₁ = n₂ sin θ₂",
      expected: `error < ${sci(TIGHT)}`,
      actual: `max error ${sci(snellError)}`,
      pass: snellError < TIGHT,
    },
    {
      name: `Total internal reflection past the critical angle (${critical.toFixed(2)}°)`,
      formula: "θc = asin(n₂ / n₁)",
      expected: "refracts at 41.5°, reflects at 42°",
      actual: `${snell(deg(41.5), N, 1) === null ? "reflects" : "refracts"} at 41.5°, ${snell(deg(42), N, 1) === null ? "reflects" : "refracts"} at 42°`,
      pass: snell(deg(41.5), N, 1) !== null && snell(deg(42), N, 1) === null,
    },
    {
      name: "Reflectance at normal incidence",
      formula: "R₀ = ((n₁ − n₂) / (n₁ + n₂))²",
      expected: "0.0400",
      actual: fmt(r0),
      pass: Math.abs(r0 - 0.04) < TIGHT,
    },
    {
      name: "p-polarised reflectance vanishes at Brewster's angle",
      formula: "θB = atan(n₂ / n₁)",
      expected: "θB = 56.31°, Rp = 0",
      actual: `θB = ${toDeg(brewster).toFixed(2)}°, Rp = ${sci(rpAtBrewster)}`,
      pass: Math.abs(toDeg(brewster) - 56.31) < 0.005 && rpAtBrewster < TIGHT,
    },
    {
      name: "Reflectance approaches 1 at grazing incidence",
      formula: "R → 1 as θ → 90°",
      expected: "> 0.999",
      actual: fmt(grazing),
      pass: grazing > 0.999,
    },
    {
      name: "Energy is conserved: reflected and transmitted parts, computed apart, sum to 1",
      formula: "R + T = 1, T from ts and tp",
      expected: `error < ${sci(TIGHT)}`,
      actual: `max error ${sci(energyError)}`,
      pass: energyError < TIGHT,
    },
    {
      name: "Schlick's approximation tracks the exact equations",
      formula: "R ≈ R₀ + (1 − R₀)(1 − cos θ)⁵",
      expected: "max deviation < 0.04",
      actual: `max deviation ${fmt(schlickError)}`,
      pass: schlickError < 0.04,
    },
    {
      name: "Bezel shift matches an independent vector ray trace",
      formula: "h · tan(θi − θt) = traced offset",
      expected: `error < ${sci(TIGHT)} px`,
      actual: `max error ${sci(traceError)} px`,
      pass: traceError < TIGHT,
    },
    {
      name: "With n = 1 the glass bends and reflects nothing, even at grazing angles",
      formula: "n₁ = n₂ ⇒ θt = θi, R = 0",
      expected: "shift 0 px, R 0",
      actual: `max shift ${sci(unitShift)} px, max R ${sci(unitReflect)}`,
      pass: unitShift < TIGHT && unitReflect < TIGHT,
    },
  ];
}
