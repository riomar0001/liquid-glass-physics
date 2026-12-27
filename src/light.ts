export type Light = { x: number; y: number };

/** Distance of the light from the panel centre, in panel half-sizes: the panel's corner, so it sits on the edge. */
const EDGE = Math.SQRT2;
export const DEFAULT_LIGHT_ANGLE = 135;
/** Degrees of phone tilt that swing the light one panel half-size. */
const TILT_PER_UNIT = 45;
/** How far people tip a phone back while reading it; at this pitch the light is at its default. */
const READING_PITCH = 45;

/** Light direction for an angle in degrees, counter-clockwise from the right (screen y points down). */
export function lightFromAngle(degrees: number): Light {
  if (!Number.isFinite(degrees)) throw new RangeError(`lightFromAngle: angle must be finite, got ${degrees}`);
  const a = (degrees * Math.PI) / 180;
  return { x: EDGE * Math.cos(a), y: -EDGE * Math.sin(a) };
}

/**
 * Light direction for a phone's tilt (DeviceOrientationEvent beta and gamma, degrees). The light stays fixed in
 * the room, so tilting the phone one way swings it the other way around the panel's edge. Null when a reading
 * is missing.
 */
export function lightFromTilt(beta: number | null, gamma: number | null): Light | null {
  if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const base = lightFromAngle(DEFAULT_LIGHT_ANGLE);
  const x = base.x - gamma / TILT_PER_UNIT;
  const y = base.y - (beta - READING_PITCH) / TILT_PER_UNIT;
  const len = Math.hypot(x, y);
  // A tilt that exactly cancels the default leaves no direction; keep the default rather than jump.
  if (len < 1e-9) return base;
  return { x: (EDGE * x) / len, y: (EDGE * y) / len };
}

export type TiltStartMode = "off" | "button" | "auto";

/**
 * Phones only. Where the browser asks permission (iOS Safari), it does so only from a tap, so tilt waits for one;
 * elsewhere (Android) motion readings need no prompt and tilt starts with the page.
 */
export function tiltStartMode(device: {
  hasMotionEvents: boolean;
  touchScreen: boolean;
  needsPermission: boolean;
}): TiltStartMode {
  if (!device.hasMotionEvents || !device.touchScreen) return "off";
  return device.needsPermission ? "button" : "auto";
}
