import { expect, test } from "vitest";
import { menuPull } from "./gallery";

test("a dragged menu follows ever less and never far", () => {
  expect(menuPull(0)).toBe(0);
  expect(menuPull(90)).toBe(8);
  expect(menuPull(-90)).toBe(-8);
  expect(menuPull(10_000)).toBeLessThan(16);
  expect(() => menuPull(Number.NaN)).toThrow(RangeError);
});
