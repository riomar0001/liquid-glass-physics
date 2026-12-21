export type Light = { x: number; y: number };

/** Distance of the light from the panel centre, in panel half-sizes: the panel's corner, so it sits on the edge. */
const EDGE = Math.SQRT2;
export const DEFAULT_LIGHT_ANGLE = 135;

/** Light direction for an angle in degrees, counter-clockwise from the right (screen y points down). */
export function lightFromAngle(degrees: number): Light {
  if (!Number.isFinite(degrees)) throw new RangeError(`lightFromAngle: angle must be finite, got ${degrees}`);
  const a = (degrees * Math.PI) / 180;
  return { x: EDGE * Math.cos(a), y: -EDGE * Math.sin(a) };
}

