# Liquid Glass Proof Site Implementation Plan

**Goal:** A one-page site that renders a draggable glass panel from Snell's law and the Fresnel equations, and verifies both formulas in the page.

**Architecture:** Pure physics functions in `src/physics.ts`, tested by Vitest and re-run in the page by `src/checks.ts`. A WebGL2 fragment shader in `src/glass.ts` ports the same formulas per pixel over a procedurally drawn background. `src/main.ts` wires controls, drag, plots and the check table.

**Tech Stack:** Vite, TypeScript (strict), Vitest, WebGL2, Canvas 2D. No UI framework.

**Spec:** `docs/design.md`

## Global Constraints

- Angles in radians inside code; degrees only in displayed text.
- Refractive index slider n: 1.0–2.4. Default n = 1.5.
- Fresnel reference values: R = 0.04 at 0° for n = 1.5; Rp = 0 at Brewster's angle 56.31°; R → 1 at 90°; R + T = 1.
- Fallback rim when Fresnel is off: `max(0, 1 - |d - 1.5| / 1.25) * (0.2 + 0.8 * facing²)`, light direction (−√½, −√½).
- No Apple images; link the press release only.
- Local git only; never push.

## Review Focus

- n = 1.0: no bending and no reflection anywhere (shift 0, R 0). Test in Task 1.
- Total internal reflection (n₁ > n₂ past the critical angle): `snell` returns null, `fresnel` returns r = 1, t = 0. Test in Task 1.
- Bezel edge t = 0, where the squircle slope is infinite: shift is finite (0), no NaN. Test in Task 1; shader clamps t ≥ 1e-4.
- Bezel wider than half the panel: shader clamps bezel to min(w, h) / 2, no NaN pixels. Checked in Task 4.
- WebGL2 unavailable: the stage shows a visible message; the checks and plots still work. Checked in Task 4.

---

### Task 1: Scaffold and physics module

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/physics.ts`
- Test: `src/physics.test.ts`

**Interfaces:**
- Produces (all in `src/physics.ts`):
  - `snell(thetaI: number, n1: number, n2: number): number | null` — refraction angle; null on total internal reflection.
  - `fresnel(cosI: number, n1: number, n2: number): { rs: number; rp: number; r: number; t: number }` — exact; r = (rs + rp) / 2, t = 1 − r; TIR → rs = rp = r = 1, t = 0.
  - `schlick(cosI: number, n1: number, n2: number): number`
  - `brewsterAngle(n1: number, n2: number): number` — atan(n2 / n1).
  - `squircle(t: number): number` — (1 − (1 − t)⁴)^¼, t ∈ [0, 1].
  - `squircleSlope(t: number): number` — analytic derivative.
  - `bezelShift(t: number, bezel: number, thickness: number, n: number): number` — lateral shift (px) of a straight-down ray: height h = squircle(t)·thickness, slope = squircleSlope(t)·thickness/bezel, θi = atan(slope), θt = snell(θi, 1, n), shift = h·tan(θi − θt).
  - `traceShift(t: number, bezel: number, thickness: number, n: number): number` — independent vector check: refract d = (0, −1) about the unit surface normal with the vector form of Snell (GLSL `refract`), run to depth h, return the horizontal offset.

- [ ] **Step 1: Scaffold.** `npm create vite@latest . -- --template vanilla-ts`, then `npm i -D vitest`. Add `"test": "vitest run"`. Enable `strict`, `noUncheckedIndexedAccess`.
- [ ] **Step 2: Write the failing tests** in `src/physics.test.ts`:

```ts
const deg = (d: number) => (d * Math.PI) / 180;
test("snell holds n1 sin θ1 = n2 sin θ2", () => {
  for (let a = 0; a < 90; a += 5) {
    const t = snell(deg(a), 1, 1.5)!;
    expect(Math.sin(deg(a))).toBeCloseTo(1.5 * Math.sin(t), 12);
  }
});
test("snell returns null past the critical angle", () => {
  expect(snell(deg(42), 1.5, 1)).not.toBeNull();
  expect(snell(deg(42.5), 1.5, 1)).toBeNull();
});
test("fresnel reference values", () => {
  expect(fresnel(1, 1, 1.5).r).toBeCloseTo(0.04, 6);
  expect(fresnel(Math.cos(brewsterAngle(1, 1.5)), 1, 1.5).rp).toBeCloseTo(0, 9);
  expect(brewsterAngle(1, 1.5) * 180 / Math.PI).toBeCloseTo(56.31, 2);
  expect(fresnel(1e-6, 1, 1.5).r).toBeGreaterThan(0.999);
  for (let a = 0; a < 90; a += 7) { const f = fresnel(Math.cos(deg(a)), 1, 1.5); expect(f.r + f.t).toBeCloseTo(1, 12); }
  expect(fresnel(Math.cos(deg(60)), 1.5, 1)).toMatchObject({ r: 1, t: 0 });
});
test("schlick stays within 0.04 of exact for n = 1.5 (max 0.036 at 85°)", () => {
  for (let a = 0; a < 90; a++) expect(Math.abs(schlick(Math.cos(deg(a)), 1, 1.5) - fresnel(Math.cos(deg(a)), 1, 1.5).r)).toBeLessThan(0.04);
});
test("bezelShift matches an independent ray trace", () => {
  for (let k = 1; k < 100; k++) expect(bezelShift(k / 100, 22, 26, 1.5)).toBeCloseTo(traceShift(k / 100, 22, 26, 1.5), 9);
});
test("n = 1 bends nothing; edge is finite", () => {
  for (let k = 0; k <= 100; k++) expect(bezelShift(k / 100, 22, 26, 1)).toBeCloseTo(0, 12);
  expect(bezelShift(0, 22, 26, 1.5)).toBe(0);
  for (let k = 0; k <= 100; k++) expect(Number.isFinite(bezelShift(k / 100, 22, 26, 1.5))).toBe(true);
});
test("fresnel at n = 1 reflects nothing", () => {
  expect(fresnel(Math.cos(deg(70)), 1, 1).r).toBeCloseTo(0, 12);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, functions not defined.
- [ ] **Step 4:** Implement `src/physics.ts`. Reject non-finite or out-of-range inputs (n ≤ 0, t ∉ [0, 1], cosI ∉ [0, 1]) with `RangeError`.
- [ ] **Step 5:** Run `npm test`. Expected: all PASS.
- [ ] **Step 6:** Commit `feat(physics): Add Snell, Fresnel and squircle bezel functions`.

### Task 2: In-page checks

**Files:**
- Create: `src/checks.ts`
- Test: `src/checks.test.ts`

**Interfaces:**
- Consumes: Task 1 functions.
- Produces: `type Check = { name: string; formula: string; expected: string; actual: string; pass: boolean }`; `runChecks(): Check[]` — the same assertions as Task 1, values formatted for display (degrees, 4 decimals).

- [ ] **Step 1: Failing test:** `expect(runChecks().length).toBeGreaterThanOrEqual(7); expect(runChecks().every(c => c.pass)).toBe(true);`
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `runChecks` with checks for: Snell identity sweep (max error), TIR null, R(0°) = 0.04, Brewster 56.31° and Rp = 0, R(90°) → 1, R + T = 1 (max error), Schlick max deviation, bezelShift vs traceShift (max error), n = 1 shift = 0.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(checks): Verify the physics formulas in the page`.

### Task 3: Background and WebGL glass renderer

**Files:**
- Create: `src/background.ts`, `src/glass.ts`

**Interfaces:**
- Produces:
  - `drawBackground(canvas: HTMLCanvasElement, width: number, height: number): void` — gradient, coloured shapes, stripes and lines of text, sized in device pixels.
  - `type GlassState = { panel: { x: number; y: number; w: number; h: number; radius: number }; n: number; thickness: number; bezel: number; blur: number; snell: boolean; fresnel: boolean; light: { x: number; y: number } }` — CSS px; light in panel-relative unit coordinates.
  - `createGlass(canvas: HTMLCanvasElement, background: HTMLCanvasElement): { render(state: GlassState): void; setBackground(bg: HTMLCanvasElement): void; dispose(): void } | null` — null when WebGL2 or shader compilation fails (log the reason).

Shader, per pixel inside the rounded rect (signed distance field):
1. depth d = −sdf; bezel b = min(bezel, w/2, h/2); t = clamp(d / b, 1e-4, 1).
2. 2D outward normal g = ∇sdf; slope s = squircleSlope(t)·thickness/b.
3. Snell on: shift = bezelShift (same formula as Task 1, with uniform n); sample the background at p − g·shift. Snell off: sample at p.
4. Blur the sample with a 16-tap Gaussian (σ = blur), as in the portfolio's `lib/glassGL.ts`.
5. 3D normal N = normalize(−g·s, 1), view V = (0, 0, 1), cosI = N·V.
6. Fresnel on: R = exact Fresnel(cosI, 1, n); reflection colour = blurred background sampled at p + g·shift·2 lifted toward white (mix 0.5); colour = mix(refracted, reflection, R); specular = Fresnel at the half-vector angle × pow(max(N·H, 0), 60), L = normalize(light.x, light.y, 0.7). Fresnel off: add the Global Constraints fallback rim.
7. Outside the panel: plain background. Interior (t = 1): blurred background, slight white tint 0.06.

- [ ] **Step 1:** Implement `background.ts` and `glass.ts`.
- [ ] **Step 2:** `npx tsc --noEmit` → no errors.
- [ ] **Step 3:** Commit `feat(glass): Render the panel with Snell refraction and Fresnel reflection`.

### Task 4: Page: controls, plots, checks, Apple mapping

**Files:**
- Modify: `index.html`
- Create: `src/main.ts`, `src/plots.ts`, `src/style.css`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `drawShiftPlot(canvas: HTMLCanvasElement, bezel: number, thickness: number, n: number): void`; `drawFresnelPlot(canvas: HTMLCanvasElement, n: number): void` (Rs, Rp, R curves vs 0–90°, Brewster marked).

- [ ] **Step 1:** `index.html` sections in order: title + one-line claim; stage (canvas + draggable panel); controls (Snell and Fresnel toggles; sliders n 1.0–2.4 step 0.01, thickness, bezel, blur, each with a live value); plots; check table from `runChecks()`; mapping table (Apple phrase → formula → toggle) with a link to the press release; a note naming the non-physical parts (blur, tint).
- [ ] **Step 2:** `main.ts`: size canvas by `devicePixelRatio`, redraw the background on resize, drag the panel with pointer events (keyboard arrows move it too), pointer position over the stage sets the light, re-render on every control change. When `createGlass` returns null, show "WebGL2 is unavailable" in the stage.
- [ ] **Step 3:** `npm run build` → succeeds.
- [ ] **Step 4:** Commit `feat(page): Add controls, plots, checks and the Apple feature map`.

### Task 5: Browser verification

- [ ] **Step 1:** Run `npm run dev` and open http://localhost:5173.
- [ ] **Step 2:** Confirm no console errors; every check row shows pass.
- [ ] **Step 3:** Screenshot: defaults; n = 1.0 (no bending); Fresnel off (fallback rim); bezel at maximum (no NaN artefacts).
- [ ] **Step 4:** Fix and commit any defects found, one commit each.
