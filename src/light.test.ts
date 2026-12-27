import { lightFromAngle, lightFromTilt, tiltStartMode } from "./light";

const lean = (l: { x: number; y: number }) => Math.hypot(l.x, l.y);

test("angle 135° puts the light at the top-left, as the default (-1, -1)", () => {
  const l = lightFromAngle(135);
  expect(l.x).toBeCloseTo(-1, 12);
  expect(l.y).toBeCloseTo(-1, 12);
});

test("angle is measured counter-clockwise from the right, with screen y pointing down", () => {
  expect(lightFromAngle(0).x).toBeCloseTo(Math.SQRT2, 12);
  expect(lightFromAngle(90).y).toBeCloseTo(-Math.SQRT2, 12);
  expect(lightFromAngle(270).y).toBeCloseTo(Math.SQRT2, 12);
});

test("non-finite angles are rejected", () => {
  expect(() => lightFromAngle(Number.NaN)).toThrow(RangeError);
});

test("a phone held at reading pitch and level keeps the default top-left light", () => {
  const l = lightFromTilt(45, 0)!;
  expect(l.x).toBeCloseTo(-1, 12);
  expect(l.y).toBeCloseTo(-1, 12);
});

test("tilting the phone swings the fixed light the opposite way around the edge", () => {
  expect(lightFromTilt(45, 30)!.x).toBeLessThan(-1);
  expect(lightFromTilt(75, 0)!.y).toBeLessThan(-1);
});

test("the light always stays on the edge, never overhead", () => {
  for (const [beta, gamma] of [
    [45, 0],
    [0, -45],
    [180, 90],
    [-90, 30],
    [10, -80],
  ] as const) {
    expect(lean(lightFromTilt(beta, gamma)!)).toBeCloseTo(Math.SQRT2, 12);
  }
});

test("missing tilt readings are ignored", () => {
  expect(lightFromTilt(null, 10)).toBeNull();
  expect(lightFromTilt(45, Number.NaN)).toBeNull();
});

test("tilt is not offered without motion events or without a touch screen", () => {
  expect(tiltStartMode({ hasMotionEvents: false, touchScreen: true, needsPermission: false })).toBe("off");
  expect(tiltStartMode({ hasMotionEvents: true, touchScreen: false, needsPermission: false })).toBe("off");
});

test("tilt starts by itself where the browser needs no permission, as on Android", () => {
  expect(tiltStartMode({ hasMotionEvents: true, touchScreen: true, needsPermission: false })).toBe("auto");
});

test("tilt waits for a tap where the browser asks permission, as on iPhone", () => {
  expect(tiltStartMode({ hasMotionEvents: true, touchScreen: true, needsPermission: true })).toBe("button");
});
