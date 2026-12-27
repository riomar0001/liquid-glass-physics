import { expect, test } from "vitest";
import { springStep } from "./lens";

const spring = { stiffness: 480, damping: 32 };

test("the lens springs to its tab with one small overshoot and stops there", () => {
  let m = { x: 0, v: 0 };
  let peak = 0;
  for (let t = 0; t < 1200; t += 16) {
    m = springStep(m, 1, spring, 16);
    peak = Math.max(peak, m.x);
  }
  expect(peak).toBeGreaterThan(1);
  expect(peak).toBeLessThan(1.1);
  expect(m.x).toBeCloseTo(1, 3);
  expect(m.v).toBeCloseTo(0, 2);
});

test("a long pause does not throw the lens", () => {
  expect(springStep({ x: 0, v: 0 }, 1, spring, 60_000)).toEqual(springStep({ x: 0, v: 0 }, 1, spring, 32));
  expect(() => springStep({ x: 0, v: 0 }, Number.NaN, spring, 16)).toThrow(RangeError);
});
