import { fitShape, SHAPES } from "./shape";

test("a shape that fits keeps its design size", () => {
  expect(fitShape(SHAPES.rectangle, 1000, 1000)).toEqual({ w: 360, h: 200, radius: 44 });
});

test("a shape too big for the stage scales down whole, keeping its proportions", () => {
  const s = fitShape(SHAPES.rectangle, 180, 1000);
  expect(s.w).toBeCloseTo(180, 9);
  expect(s.h).toBeCloseTo(100, 9);
  expect(s.radius).toBeCloseTo(22, 9);
});

test("a circle stays a circle when the stage is narrow", () => {
  const s = fitShape(SHAPES.circle, 150, 1000);
  expect(s.w).toBeCloseTo(s.h, 9);
  expect(s.radius).toBeCloseTo(s.w / 2, 9);
});

test("a capsule's ends are full semicircles", () => {
  const s = fitShape(SHAPES.capsule, 1000, 1000);
  expect(s.radius).toBe(s.h / 2);
});

test("an empty stage is rejected", () => {
  expect(() => fitShape(SHAPES.circle, 0, 400)).toThrow(RangeError);
  expect(() => fitShape(SHAPES.circle, 400, Number.NaN)).toThrow(RangeError);
});
