# Liquid Glass proof site — design

Approved 2026-12-21.

## Intent

Demonstrate that Snell's law and the Fresnel equations, implemented directly,
produce a glass material with the features Apple describes for Liquid Glass.
The site is the evidence for the mini paper "A Physics-Based Approach to
Reproducing Apple's Liquid Glass Visual Effects Using Snell's Law and Fresnel
Equations". It does not claim that Apple uses these formulas.

## Goals

- A live glass panel the reader can drag over a background, rendered with
  WebGL2 so it works in every modern browser.
- Toggles for each formula: turning one off removes its visible feature.
- Sliders for refractive index n (1.0–2.4), thickness, bezel width and blur.
  At n = 1.0 the panel stops bending light.
- An in-page check panel that runs the physics module and shows
  expected vs actual, pass/fail:
  - Snell: n₁·sin θ₁ = n₂·sin θ₂ over an angle sweep; the bezel shift matches
    an independent ray trace.
  - Fresnel: R = 0.04 at 0° (n = 1.5), Rp = 0 at Brewster's angle (56.31°),
    R → 1 at 90°, R + T = 1.
- Two plots: lateral shift across the bezel, and reflectance R(θ).
- A table mapping phrases from Apple's press release to formulas, linking
  https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/

## Non-goals

- Pixel matching Apple's renders.
- Refracting the live DOM behind the panel.
- Using or rehosting Apple imagery.
- Hosting or deployment.

## Approaches considered

1. Vite + TypeScript + WebGL2, one static page — chosen: small, cross-browser,
   repeatable screenshots.
2. Next.js like the portfolio — more setup than one page needs.
3. The portfolio's SVG backdrop-filter — refracts the real page but only in
   Chromium, weak for a proof.

## Build decisions

- Vite, strict TypeScript, Vitest; no UI framework.
- `src/physics.ts`: pure functions — Snell with total internal reflection,
  exact Fresnel (s, p, unpolarized) and Schlick, squircle surface profile and
  bezel shift (ported from the portfolio's `lib/liquidGlass.ts`). Tested by
  Vitest and by the in-page check panel.
- `src/glass.ts`: WebGL2 shader. Per pixel: surface normal from the panel's
  rounded-rect distance field and squircle profile → Snell picks the
  background sample → Fresnel blends reflection and a specular highlight; the
  light direction follows the pointer.
- Background drawn procedurally (colours, shapes, text lines) — no licensing,
  and bending is easy to see.
- With Fresnel off, the rim falls back to the portfolio's hand-tuned highlight
  (0.2 + 0.8·facing²) for a before/after comparison.

## Left to the builder

Layout and styling of the page, plot rendering, slider ranges other than n.
