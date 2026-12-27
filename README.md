# A Physics-Based Approach to Reproducing Apple's Liquid Glass Visual Effects Using Snell's Law and Fresnel Equations

Mario Inguito _et al._

A one-page site that draws an Apple-style Liquid Glass panel from **Snell's law** and the **Fresnel equations**,
and checks both formulas in the reader's browser. It shows that two laws of optics can produce the look Apple
describes. It does not claim that Apple uses them: Apple has not published how Liquid Glass is rendered.

## Background

Apple introduced Liquid Glass in June 2025 and describes it in optical terms: it "reflects and refracts its
surroundings". Apple has not published how it is rendered. Web glass effects ("glassmorphism") usually blur the
backdrop with CSS, which frosts it but does not bend it. A
[kube.io article](https://kube.io/blog/liquid-glass-css-svg/) bends the backdrop with an SVG displacement map
computed from Snell's law, in Chromium only and without the Fresnel equations. This project asks whether Snell's law
and the Fresnel equations together are enough to reproduce the features Apple names, and evaluates both per pixel in
WebGL2.

One more feature is not in Apple's description but shows on its devices: coloured fringes where the glass's edge
crosses bright detail. The page reproduces it with dispersion, an index that depends on colour (formula 3).

## Run it

```sh
npm install
npm run dev     # http://localhost:5173
npm test        # formula tests (Vitest)
npm run build   # type-check and production build
```

The live glass needs WebGL2. Without it, the plots and formula checks still run.

## The formulas and how they are used

Every formula lives twice: as tested TypeScript in [`src/physics.ts`](src/physics.ts), and as a per-pixel GLSL
port in the fragment shader in [`src/glass.ts`](src/glass.ts). [`src/checks.ts`](src/checks.ts) runs the
TypeScript versions in the page and compares them with textbook values.

### 1. The bezel profile (squircle)

The glass is flat on top and curves down to the screen at its edge, across a band called the bezel. At a
fraction $t$ of the way in from the outer edge ($t = 0$ at the edge, $t = 1$ where the flat top starts), its
height is

$$h(t) = \left(1 - (1 - t)^4\right)^{1/4}, \qquad h'(t) = \frac{(1 - t)^3}{\left(1 - (1 - t)^4\right)^{3/4}}$$

scaled by the glass thickness. The slope is infinite at the outer edge, where the glass stands vertical.

**Used for:** the surface normal at each pixel of the rim. The shader finds the direction to the nearest edge from
a rounded-rectangle distance field, then tilts the normal by the slope: `N = normalize(vec3(g * slope, 1))`.
Functions: `squircle`, `squircleSlope`.

### 2. Snell's law (refraction)

$$n_1 \sin\theta_1 = n_2 \sin\theta_2$$

Light from above enters the glass ($n_1 = 1$ for air, $n_2 = n$ for glass, 1.5 by default). On the flat top it
arrives straight on and does not bend. On the rim it meets the tilted surface at $\theta_i = \arctan h'$ and
bends to $\theta_t = \arcsin(\sin\theta_i / n)$.

**Used for:** how far each pixel of the rim shifts what you see through it. A ray travelling through glass of
height $h$ moves sideways by

$$\Delta = h \tan(\theta_i - \theta_t)$$

The shader reads the backdrop at `p - g * shift`, so the rim shows the scene from further inside the panel. That
is what makes the edge look curved and bends the grid behind it. Functions: `snell`, `bezelShift`.

The same shift is cross-checked by tracing the ray with the vector form of the law (`traceShift`, as GLSL's
`refract` computes it):

$$\mathbf{t} = \eta\,\mathbf{i} + \left(\eta\cos\theta_i - \sqrt{k}\right)\mathbf{n}, \qquad k = 1 - \eta^2\left(1 - \cos^2\theta_i\right), \quad \eta = n_1 / n_2$$

Past the critical angle $\theta_c = \arcsin(n_2 / n_1)$ (41.81° from glass at 1.5 into air) there is no refracted
ray: total internal reflection. `snell` returns `null` there.

### 3. Dispersion

Dispersion is not part of Snell's law. It is a property of the material: its index changes with the wavelength of
the light, and glass bends blue more than red. Real glass follows a smooth curve such as Cauchy's equation,
$n(\lambda) = A + B/\lambda^2$. The shader stands in for it with one index per colour channel, spread around $n$ by
the Dispersion control $\delta = n_\text{blue} - n_\text{red}$:

$$n_\text{red} = n - \tfrac{\delta}{2}, \qquad n_\text{green} = n, \qquad n_\text{blue} = n + \tfrac{\delta}{2}$$

**Used for:** the coloured fringes at the rim. Snell's law runs once per channel, and each channel reads the
backdrop at its own shift, so blue lands further in than red. $\delta = 0$ skips this step. With Snell's law off,
nothing bends, so the fringes go too.

### 4. The Fresnel equations (reflection)

For a ray that meets the surface at $\theta_i$ and refracts to $\theta_t$, the reflected fractions of s- and
p-polarised light are

$$R_s = \left(\frac{n_1\cos\theta_i - n_2\cos\theta_t}{n_1\cos\theta_i + n_2\cos\theta_t}\right)^2, \qquad R_p = \left(\frac{n_1\cos\theta_t - n_2\cos\theta_i}{n_1\cos\theta_t + n_2\cos\theta_i}\right)^2, \qquad R = \frac{R_s + R_p}{2}$$

**Used for:** how much of each pixel is reflection rather than the refracted backdrop: `c = mix(c, reflection, R)`.
On the flat top $R \approx 4\%$, so the glass looks clear. On the steep rim $R$ rises toward 1, so the edge turns
into a bright, mirror-like line. The highlight comes from the same $R$: the rim reflects a light band at the chosen
light angle, so the line is brightest on the edge that faces the light. Function: `fresnel`.

### 5. Reference formulas used in checks and readouts

| Formula                                                                             | Where it is used                                                            |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| $R_0 = \left(\frac{n_1 - n_2}{n_1 + n_2}\right)^2$, reflectance head-on             | The "R₀" readout on the stage, and a check that it is 4% for $n = 1.5$      |
| $T = \frac{n_2\cos\theta_t}{n_1\cos\theta_i}\,t^2$ from the transmission amplitudes | `transmittance`, computed apart from $R$, so the check $R + T = 1$ can fail |
| $\theta_B = \arctan(n_2 / n_1)$, Brewster's angle                                   | The marker on the reflectance plot, and a check that $R_p = 0$ there        |
| $R \approx R_0 + (1 - R_0)(1 - \cos\theta)^5$, Schlick's approximation              | A check that the exact equations stay within 0.04 of this common shortcut   |

## What is design, not physics

Physics sets how far each ray bends and what fraction of light reflects. These parts are design choices, and the
page lists them too:

- The blur: a two-pass Gaussian blur of the backdrop, plus a 6% white tint.
- The reflected scene: the flat top reflects a plain light grey, and the rim reflects the backdrop just beyond
  its edge.
- The light: a thin band on the horizon at 1.6× white, multiplied by the Density control; the far edge reflects half
  of it. Density also sets the glow under a touch.
- The amount of dispersion: the default, 0.05, is about six times that of crown glass (about 0.008), so the
  fringes are easy to see. It uses three colours rather than a full spectrum, and keeps red's index at 1 or more.
- The controls and sample components: short parts scale thickness and bezel down with their height, use half the
  blur, and carry a stronger tint so labels stay readable. [`src/surface.ts`](src/surface.ts) draws them with the
  same shader, on one canvas behind the real HTML controls. Coloured
  glass takes its tone from what is behind it.
- The motion, timed frame by frame from Apple's [Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/)
  and from iOS screen recordings. Thumbs lift into clear lenses, stretch while they move and spring home; a touch lights
  the glass from inside; a button blooms into its menu. [`src/style.css`](src/style.css) animates registered custom
  properties, and the shader reads them every frame. Reduced motion turns the springs, stretching and morphing off.
- The tab and segmented controls: [`src/lens.ts`](src/lens.ts) draws the selection as a second piece of glass above
  the bar and paints the selected labels into it, because a shader cannot bend HTML.
- The view through a lifted tab or switch lens is drawn smaller (0.86× and 0.76×), so the edges behind it show inside.
  Snell's law bends the rim on top of that, but does not cause the shrinking.
- The thin rim line drawn when the Fresnel equations are switched off, for comparison.

## Conclusion

Snell's law and the Fresnel equations are enough to produce each optical feature Apple names: the bend at the edge,
a clear top that reflects about 4%, and a bright rim that faces the light. The blur, tint, reflected scene and light
band remain design choices. The model refracts once, at the top surface, and splits light into three colours rather than a full spectrum. Because Apple has
not published its method, this shows the laws can produce the effect, not that Apple uses them. Next steps: compare
against screenshots of Apple's devices, sample dispersion across the full spectrum, and trace the refraction at the back surface.

## Credits

The idea of computing the refraction with Snell's law over a squircle-shaped bezel comes from
[Liquid Glass in the Browser: Refraction with CSS and SVG](https://kube.io/blog/liquid-glass-css-svg/) on kube.io
(September 2025). That post refracts with an SVG displacement map. This project evaluates the same law per pixel
in a WebGL2 shader and adds the Fresnel equations for reflection.

Apple's description of Liquid Glass is from its
[June 2025 press release](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/).
