export type FresnelTerms = { rs: number; rp: number; r: number; t: number };

function requireIndex(n: number, name: string): void {
  if (!(Number.isFinite(n) && n > 0))
    throw new RangeError(`${name} must be a positive finite refractive index, got ${n}`);
}

function requireUnit(x: number, name: string): void {
  if (!(Number.isFinite(x) && x >= 0 && x <= 1)) throw new RangeError(`${name} must be in [0, 1], got ${x}`);
}

function requirePositive(x: number, name: string): void {
  if (!(Number.isFinite(x) && x > 0)) throw new RangeError(`${name} must be positive and finite, got ${x}`);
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

/** cos θt, or null on total internal reflection; equal indices are no interface, so the ray passes straight. */
function transmittedCos(cosI: number, n1: number, n2: number): number | null {
  if (n1 === n2) return cosI;
  const sinT = (n1 / n2) * Math.sqrt(1 - cosI * cosI);
  return sinT >= 1 ? null : Math.sqrt(1 - sinT * sinT);
}

/** Exact Fresnel reflectance for s- and p-polarised light; r is the unpolarised mean, t its transmittance. */
export function fresnel(cosI: number, n1: number, n2: number): FresnelTerms {
  requireUnit(cosI, "cosI");
  requireIndex(n1, "n1");
  requireIndex(n2, "n2");
  if (n1 === n2) return { rs: 0, rp: 0, r: 0, t: 1 };
  const cosT = transmittedCos(cosI, n1, n2);
  if (cosT === null) return { rs: 1, rp: 1, r: 1, t: 0 };
  const rs = ((n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT)) ** 2;
  const rp = ((n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI)) ** 2;
  return { rs, rp, r: (rs + rp) / 2, t: transmittance(cosI, n1, n2) };
}

/**
 * Unpolarised transmittance from the Fresnel transmission amplitudes ts, tp, scaled by the beam's change in
 * width and speed (n2 cos θt / n1 cos θi). Computed apart from R so that R + T = 1 is a real check.
 */
export function transmittance(cosI: number, n1: number, n2: number): number {
  requireUnit(cosI, "cosI");
  requireIndex(n1, "n1");
  requireIndex(n2, "n2");
  if (n1 === n2) return 1;
  const cosT = transmittedCos(cosI, n1, n2);
  if (cosT === null) return 0;
  // (n2 cos θt / n1 cos θi) · t², with t = 2 n1 cos θi / denominator; written without dividing by cos θi.
  const k = 4 * n1 * n2 * cosI * cosT;
  const ts = k / (n1 * cosI + n2 * cosT) ** 2;
  const tp = k / (n1 * cosT + n2 * cosI) ** 2;
  return (ts + tp) / 2;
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

/** Height profile of the bezel, 0 at the outer edge (t = 0) to 1 where it meets the flat top (t = 1). */
export function squircle(t: number): number {
  requireUnit(t, "t");
  return Math.pow(1 - Math.pow(1 - t, 4), 0.25);
}

/** d/dt of squircle; infinite at t = 0, where the bezel stands vertical. */
export function squircleSlope(t: number): number {
  requireUnit(t, "t");
  const u = 1 - t;
  return (u * u * u) / Math.pow(1 - u * u * u * u, 0.75);
}

function bezelGeometry(t: number, bezel: number, thickness: number, n: number) {
  requireUnit(t, "t");
  requirePositive(bezel, "bezel");
  requirePositive(thickness, "thickness");
  requireIndex(n, "n");
  // The model sends light from air into glass; n < 1 would make it leave a denser medium.
  if (n < 1) throw new RangeError(`n must be ≥ 1 for air-to-glass refraction, got ${n}`);
  return { height: squircle(t) * thickness, slope: (squircleSlope(t) * thickness) / bezel };
}

/** Lateral shift (px) of a straight-down ray entering the bezel at fraction t from its outer edge. */
export function bezelShift(t: number, bezel: number, thickness: number, n: number): number {
  const { height, slope } = bezelGeometry(t, bezel, thickness, n);
  if (height === 0) return 0;
  const incidence = Math.atan(slope);
  const refracted = snell(incidence, 1, n);
  if (refracted === null)
    throw new Error("unreachable: air-to-glass refraction cannot be totally internally reflected");
  return height * Math.tan(incidence - refracted);
}

/** The same shift by tracing the ray with the vector form of Snell's law (GLSL refract), as an independent check. */
export function traceShift(t: number, bezel: number, thickness: number, n: number): number {
  const { height, slope } = bezelGeometry(t, bezel, thickness, n);
  if (height === 0) return 0;
  const len = Math.hypot(slope, 1);
  const nx = -slope / len;
  const nz = 1 / len;
  const ix = 0;
  const iz = -1;
  const eta = 1 / n;
  const cosI = -(nx * ix + nz * iz);
  const k = 1 - eta * eta * (1 - cosI * cosI);
  const tx = eta * ix + (eta * cosI - Math.sqrt(k)) * nx;
  const tz = eta * iz + (eta * cosI - Math.sqrt(k)) * nz;
  return (height * tx) / -tz;
}
