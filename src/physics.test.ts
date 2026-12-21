import { brewsterAngle, fresnel, schlick, snell } from "./physics";

const deg = (d: number) => (d * Math.PI) / 180;

test("snell holds n1 sin θ1 = n2 sin θ2", () => {
  for (let a = 0; a < 90; a += 5) {
    const t = snell(deg(a), 1, 1.5);
    expect(t).not.toBeNull();
    expect(Math.sin(deg(a))).toBeCloseTo(1.5 * Math.sin(t!), 12);
  }
});

test("snell returns null past the critical angle (41.81° for 1.5 → 1)", () => {
  expect(snell(deg(41.5), 1.5, 1)).not.toBeNull();
  expect(snell(deg(42), 1.5, 1)).toBeNull();
});

test("fresnel reference values", () => {
  expect(fresnel(1, 1, 1.5).r).toBeCloseTo(0.04, 6);
  expect(fresnel(Math.cos(brewsterAngle(1, 1.5)), 1, 1.5).rp).toBeCloseTo(0, 9);
  expect((brewsterAngle(1, 1.5) * 180) / Math.PI).toBeCloseTo(56.31, 2);
  expect(fresnel(1e-6, 1, 1.5).r).toBeGreaterThan(0.999);
  for (let a = 0; a < 90; a += 7) {
    const f = fresnel(Math.cos(deg(a)), 1, 1.5);
    expect(f.r + f.t).toBeCloseTo(1, 12);
  }
  expect(fresnel(Math.cos(deg(60)), 1.5, 1)).toMatchObject({ r: 1, t: 0 });
});

test("schlick stays within 0.04 of exact for n = 1.5 (max 0.036 at 85°)", () => {
  for (let a = 0; a < 90; a++) {
    const c = Math.cos(deg(a));
    expect(Math.abs(schlick(c, 1, 1.5) - fresnel(c, 1, 1.5).r)).toBeLessThan(0.04);
  }
});

test("fresnel at n = 1 reflects nothing", () => {
  expect(fresnel(Math.cos(deg(70)), 1, 1).r).toBeCloseTo(0, 12);
});

test("out-of-range inputs are rejected", () => {
  expect(() => snell(deg(10), 0, 1.5)).toThrow(RangeError);
  expect(() => fresnel(1.5, 1, 1.5)).toThrow(RangeError);
});
