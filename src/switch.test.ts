import { expect, test } from "vitest";
import { rubberBand } from "./switch";

test("the thumb follows the finger between its ends and gives a little past them", () => {
  expect(rubberBand(0)).toBe(0);
  expect(rubberBand(0.4)).toBeCloseTo(0.4, 9);
  expect(rubberBand(1)).toBe(1);
  expect(rubberBand(1.2)).toBeGreaterThan(1);
  expect(rubberBand(50)).toBeCloseTo(1.35, 6);
  expect(rubberBand(-50)).toBeCloseTo(-0.35, 6);
  expect(() => rubberBand(Number.NaN)).toThrow(RangeError);
});
