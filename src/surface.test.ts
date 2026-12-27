import { expect, test } from "vitest";
import { partScale, thumbCentre } from "./surface";

test("small parts scale the glass down; large ones keep its full size", () => {
  expect(partScale(200, 56)).toBeCloseTo(0.5, 6);
  expect(partScale(24, 24)).toBeCloseTo(24 / 112, 6);
  expect(partScale(400, 300)).toBe(1);
  expect(() => partScale(0, 20)).toThrow(RangeError);
});

test("the thumb stays inside the track at both ends", () => {
  expect(thumbCentre(0, 0, 100, 300, 36)).toBe(18);
  expect(thumbCentre(50, 0, 100, 300, 36)).toBe(150);
  expect(thumbCentre(100, 0, 100, 300, 36)).toBe(282);
  expect(thumbCentre(1, 1, 2.4, 300, 36)).toBe(18);
});

test("the thumb rejects values off the scale", () => {
  expect(() => thumbCentre(101, 0, 100, 300, 36)).toThrow(RangeError);
  expect(() => thumbCentre(Number.NaN, 0, 100, 300, 36)).toThrow(RangeError);
  expect(() => thumbCentre(0, 0, 0, 300, 36)).toThrow(RangeError);
});
