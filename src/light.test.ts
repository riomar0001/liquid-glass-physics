import { lightFromAngle } from "./light";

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
