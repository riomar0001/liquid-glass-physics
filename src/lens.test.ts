import { expect, test } from "vitest";
import { endCorrection, springStep } from "./lens";

const spring = { stiffness: 420, damping: 31 };

test("the lens springs to its tab with a small overshoot and stops there", () => {
  let m = { x: 0, v: 0 };
  let peak = 0;
  for (let t = 0; t < 1200; t += 16) {
    m = springStep(m, 1, spring, 16);
    peak = Math.max(peak, m.x);
  }
  expect(peak).toBeGreaterThan(1);
  expect(peak).toBeLessThan(1.08);
  expect(m.x).toBeCloseTo(1, 3);
  expect(m.v).toBeCloseTo(0, 2);
});

test("a long pause does not throw the lens", () => {
  expect(springStep({ x: 0, v: 0 }, 1, spring, 60_000)).toEqual(springStep({ x: 0, v: 0 }, 1, spring, 32));
  expect(() => springStep({ x: 0, v: 0 }, Number.NaN, spring, 16)).toThrow(RangeError);
});

test("the lens reaches as far past the ends of the bar as past its top and bottom", () => {
  const box = (left: number, top: number, width: number, height: number) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRectReadOnly;
  const bar = box(0, 10, 300, 40);
  expect(endCorrection(box(200, 5, 120, 50), bar)).toBe(-15);
  expect(endCorrection(box(-30, 5, 120, 50), bar)).toBe(25);
  expect(endCorrection(box(90, 5, 120, 50), bar)).toBe(0);
});
