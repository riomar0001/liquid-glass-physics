export type FresnelTerms = { rs: number; rp: number; r: number; t: number };

function requireIndex(n: number, name: string): void {
  if (!(Number.isFinite(n) && n > 0)) throw new RangeError(`${name} must be a positive finite refractive index, got ${n}`);
}

function requireUnit(x: number, name: string): void {
  if (!(Number.isFinite(x) && x >= 0 && x <= 1)) throw new RangeError(`${name} must be in [0, 1], got ${x}`);
}

/** Refraction angle from Snell's law n1·sin θi = n2·sin θt; null on total internal reflection. */
export function snell(thetaI: number, n1: number, n2: number): number | null {
  requireIndex(n1, "n1");
  requireIndex(n2, "n2");
  if (!(Number.isFinite(thetaI) && thetaI >= 0 && thetaI <= Math.PI / 2)) {
    throw new RangeError(`thetaI must be in [0, π/2], got ${thetaI}`);
  }
  const sinT = (n1 / n2) * Math.sin(thetaI);
  return sinT > 1 ? null : Math.asin(sinT);
}

/** Exact Fresnel reflectance for s- and p-polarised light; r is the unpolarised mean, t = 1 − r. */
export function fresnel(cosI: number, n1: number, n2: number): FresnelTerms {
  requireUnit(cosI, "cosI");
  requireIndex(n1, "n1");
  requireIndex(n2, "n2");
  const sinT = (n1 / n2) * Math.sqrt(1 - cosI * cosI);
  if (sinT >= 1) return { rs: 1, rp: 1, r: 1, t: 0 };
  const cosT = Math.sqrt(1 - sinT * sinT);
  const rs = ((n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT)) ** 2;
  const rp = ((n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI)) ** 2;
  const r = (rs + rp) / 2;
  return { rs, rp, r, t: 1 - r };
}

/** Schlick's approximation. shortcut: ignores total internal reflection, so only meaningful for n1 ≤ n2. */
export function schlick(cosI: number, n1: number, n2: number): number {
  requireUnit(cosI, "cosI");
  requireIndex(n1, "n1");
  requireIndex(n2, "n2");
  const r0 = ((n1 - n2) / (n1 + n2)) ** 2;
  return r0 + (1 - r0) * (1 - cosI) ** 5;
}

/** Angle of incidence at which p-polarised reflectance vanishes. */
export function brewsterAngle(n1: number, n2: number): number {
  requireIndex(n1, "n1");
  requireIndex(n2, "n2");
  return Math.atan(n2 / n1);
}
