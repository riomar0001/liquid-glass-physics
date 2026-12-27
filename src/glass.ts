/** One piece of glass: its rectangle and corner radius, CSS px relative to the canvas. */
export type GlassPanel = {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  /** Shrinks thickness and bezel together, so a small part is a scaled-down copy of a large one. */
  scale: number;
  /** Colour in the glass, 0–1 RGB, and how much of it replaces what is seen through; a design choice. */
  tint: readonly [number, number, number, number];
};

export const CLEAR_TINT = [1, 1, 1, 0.06] as const;

/** What every piece of glass in a scene shares. */
export type GlassMaterial = {
  n: number;
  /** n_blue − n_red: red refracts at n − dispersion/2, blue at n + dispersion/2, green at n. */
  dispersion: number;
  /** Glass thickness and bezel width, CSS px. */
  thickness: number;
  bezel: number;
  /** Gaussian blur σ of what is seen through the glass, CSS px; a design choice, not part of either law. */
  blur: number;
  snell: boolean;
  fresnel: boolean;
  /** Direction from the panel centre toward the light, in panel half-sizes (y down); √2 puts it on the edge. */
  light: { x: number; y: number };
  /** Linear RGB, 0–1, of the room above the screen that the flat top reflects; the page does not model it. */
  sky: readonly [number, number, number];
};

export type GlassRenderer = {
  /** Draws the backdrop, then the panels in order. Later panels cover earlier ones. */
  render(material: GlassMaterial, panels: readonly GlassPanel[]): void;
  setBackground(background: HTMLCanvasElement): void;
  dispose(): void;
};

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// One axis of a separable Gaussian blur. 65 taps span ±3σ; past 32 px of σ·3 the taps spread out, still well
// under σ apart, so the result stays smooth.
const BLUR_TAPS = 32;
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform vec2 uDir;
uniform float uSigma;
uniform float uStride;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -${BLUR_TAPS}; i <= ${BLUR_TAPS}; i++) {
    float x = float(i) * uStride;
    float w = exp(-0.5 * x * x / (uSigma * uSigma));
    sum += texture(uSrc, uv + uDir * x / uRes).rgb * w;
    total += w;
  }
  outColor = vec4(sum / total, 1.0);
}
`;

const BACKDROP = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uRes;
out vec4 outColor;
void main() { outColor = vec4(texture(uSrc, vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes).rgb, 1.0); }
`;

// shortcut: glass over glass bends the backdrop, not the lower panel; copy the framebuffer between panels if that shows.
// The same formulas as src/physics.ts (squircle bezel, Snell's law, exact Fresnel), evaluated per pixel.
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uBlurred;
uniform vec2 uRes;
uniform vec4 uPanel;
uniform float uRadius;
uniform float uBezel;
uniform float uThickness;
uniform float uN;
uniform float uDispersion;
uniform float uDpr;
uniform bool uSnell;
uniform bool uFresnel;
uniform vec2 uLight;
uniform vec3 uSky;
uniform vec4 uTint;
out vec4 outColor;

// The light is a bright band on the horizon at the chosen angle. The rim faces the horizon, so only the rim
// reflects it, in proportion to its Fresnel reflectance; the far rim gets a share, as light that crossed the glass.
const float LIGHT_BRIGHTNESS = 1.6;
const float FAR_RIM_SHARE = 0.5;
const float FALLBACK_HIGHLIGHT = 0.55;

float roundedBox(vec2 p, vec2 centre, vec2 halfSize, float r) {
  vec2 q = abs(p - centre) - (halfSize - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float squircle(float t) { return pow(1.0 - pow(1.0 - t, 4.0), 0.25); }
float squircleSlope(float t) { float u = 1.0 - t; return u * u * u / pow(1.0 - u * u * u * u, 0.75); }

float fresnelR(float cosI, float n1, float n2) {
  if (n1 == n2) return 0.0;
  float sinT = n1 / n2 * sqrt(max(0.0, 1.0 - cosI * cosI));
  if (sinT >= 1.0) return 1.0;
  float cosT = sqrt(1.0 - sinT * sinT);
  float rs = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
  float rp = (n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI);
  return 0.5 * (rs * rs + rp * rp);
}

// Kept at ≥ 1 so a low n with high dispersion never asks red to leave a denser medium.
vec3 channelN() { return max(vec3(1.0), uN + uDispersion * vec3(-0.5, 0.0, 0.5)); }

// The backdrop after the two blur passes in createGlass.
vec3 blurred(vec2 p) { return texture(uBlurred, clamp(p / uRes, vec2(0.0), vec2(1.0))).rgb; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 halfSize = uPanel.zw * 0.5;
  vec2 centre = uPanel.xy + halfSize;
  float r = min(uRadius, min(halfSize.x, halfSize.y));
  float sdf = roundedBox(p, centre, halfSize, r);
  if (sdf > 1.0) discard;

  vec2 e = vec2(0.5, 0.0);
  vec2 grad = vec2(roundedBox(p + e.xy, centre, halfSize, r) - roundedBox(p - e.xy, centre, halfSize, r),
                   roundedBox(p + e.yx, centre, halfSize, r) - roundedBox(p - e.yx, centre, halfSize, r));
  vec2 g = length(grad) > 0.0 ? normalize(grad) : vec2(0.0);

  float bezel = min(uBezel, min(halfSize.x, halfSize.y));
  float d = -sdf;
  float t = clamp(d / bezel, 1e-4, 1.0);
  float slope = d < bezel ? squircleSlope(t) * uThickness / bezel : 0.0;

  vec3 shifts = vec3(0.0);
  if (uSnell && d < bezel) {
    float incidence = atan(slope);
    vec3 refracted = asin(sin(incidence) / channelN());
    shifts = min(squircle(t) * uThickness * tan(incidence - refracted), vec3(min(halfSize.x, halfSize.y)));
  }
  float shift = shifts.g;
  // A convex rim bends rays inward, so each pixel shows the backdrop from deeper inside the panel; each colour
  // bends by its own index, so blue lands deeper than red.
  vec3 c = vec3(blurred(p - g * shifts.r).r, blurred(p - g * shifts.g).g, blurred(p - g * shifts.b).b);
  c = mix(c, uTint.rgb, uTint.a);

  if (uFresnel) {
    vec3 N = normalize(vec3(g * slope, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);
    float R = fresnelR(clamp(dot(N, V), 0.0, 1.0), 1.0, uN);
    vec2 lightDir = length(uLight) > 0.0 ? normalize(uLight) : vec2(-0.70710678, -0.70710678);
    float facing = dot(g, lightDir);
    float lobe = max(facing, 0.0) * max(facing, 0.0) + FAR_RIM_SHARE * max(-facing, 0.0) * max(-facing, 0.0);
    // A surface reflects what it faces: the flat top (N.z = 1) faces the sky; the steep rim faces the horizon,
    // where the backdrop beyond the edge and the light band are.
    float sideways = 1.0 - N.z;
    vec3 horizon = blurred(p + g * (shift + 2.0 * bezel)) + vec3(LIGHT_BRIGHTNESS * lobe);
    vec3 reflection = mix(uSky, horizon, sideways);
    c = mix(c, reflection, R);
  } else {
    vec2 lightDir = vec2(-0.70710678, -0.70710678);
    float facing = abs(dot(g, lightDir));
    float rim = max(0.0, 1.0 - abs(d - 1.5 * uDpr) / (1.25 * uDpr)) * (0.2 + 0.8 * facing * facing);
    c = mix(c, vec3(1.0), rim * FALLBACK_HIGHLIGHT);
  }

  float coverage = clamp(0.5 - sdf, 0.0, 1.0);
  outColor = vec4(clamp(c, 0.0, 1.0), coverage);
}
`;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("glass: createShader failed");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`glass: shader compile failed: ${log}`);
  }
  return shader;
}

const POSITION_SLOT = 0;

function link(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  // All programs share one vertex array, so the position attribute must sit in the same slot in each.
  gl.bindAttribLocation(program, POSITION_SLOT, "aPos");
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`glass: program link failed: ${log}`);
  }
  return program;
}

function validateMaterial(material: GlassMaterial): void {
  const { n, dispersion, thickness, bezel, blur, light, sky } = material;
  const finite = [n, dispersion, thickness, bezel, blur, light.x, light.y, ...sky].every(Number.isFinite);
  if (!finite || sky.some((c) => c < 0 || c > 1) || n < 1 || dispersion < 0 || thickness <= 0 || bezel <= 0 || blur < 0) {
    throw new RangeError(`glass: invalid material ${JSON.stringify(material)}`);
  }
}

function validatePanel(panel: GlassPanel): void {
  const { x, y, w, h, radius, scale, tint } = panel;
  const finite = [x, y, w, h, radius, scale, ...tint].every(Number.isFinite);
  if (!finite || w <= 0 || h <= 0 || radius < 0 || scale <= 0 || tint.some((c) => c < 0 || c > 1)) {
    throw new RangeError(`glass: invalid panel ${JSON.stringify(panel)}`);
  }
}

/** Draws the background and glass panels over it. Returns null where WebGL2 or the shader is unavailable. */
export function createGlass(canvas: HTMLCanvasElement, background: HTMLCanvasElement): GlassRenderer | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) {
    console.warn("[glass] WebGL2 unavailable");
    return null;
  }
  let program: WebGLProgram;
  let blurProgram: WebGLProgram;
  let backdropProgram: WebGLProgram;
  try {
    program = link(gl, FRAGMENT);
    blurProgram = link(gl, BLUR);
    backdropProgram = link(gl, BACKDROP);
  } catch (err) {
    console.warn("[glass]", err);
    return null;
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.enableVertexAttribArray(POSITION_SLOT);
  gl.vertexAttribPointer(POSITION_SLOT, 2, gl.FLOAT, false, 0, 0);

  const makeTexture = () => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const texture = makeTexture();
  const passTextures = [makeTexture(), makeTexture()] as const;
  const framebuffers = passTextures.map((tex) => {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return fb;
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  let size = { w: 0, h: 0 };
  /** Blur σ in device px of the backdrop now in passTextures[1]; NaN forces a re-blur. */
  let blurredSigma = Number.NaN;

  const upload = (bg: HTMLCanvasElement) => {
    if (!(bg.width > 0 && bg.height > 0)) throw new RangeError(`glass: background has no pixels (${bg.width}×${bg.height})`);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bg);
    blurredSigma = Number.NaN;
    if (size.w === bg.width && size.h === bg.height) return;
    size = { w: bg.width, h: bg.height };
    for (const tex of passTextures) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size.w, size.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
  };
  upload(background);

  const blurLoc = (name: string) => gl.getUniformLocation(blurProgram, name);
  const bu = { src: blurLoc("uSrc"), res: blurLoc("uRes"), dir: blurLoc("uDir"), sigma: blurLoc("uSigma"), stride: blurLoc("uStride") };

  /** Horizontal pass into passTextures[0], vertical pass into passTextures[1]. */
  const blurBackdrop = (sigma: number) => {
    gl.useProgram(blurProgram);
    gl.bindVertexArray(vao);
    gl.viewport(0, 0, size.w, size.h);
    gl.uniform2f(bu.res, size.w, size.h);
    gl.uniform1f(bu.sigma, sigma);
    gl.uniform1f(bu.stride, Math.max(1, (3 * sigma) / BLUR_TAPS));
    gl.uniform1i(bu.src, 0);
    gl.activeTexture(gl.TEXTURE0);
    const passes: [WebGLTexture, WebGLFramebuffer | null, [number, number]][] = [
      [texture, framebuffers[0] ?? null, [1, 0]],
      [passTextures[0], framebuffers[1] ?? null, [0, 1]],
    ];
    for (const [src, target, [dx, dy]] of passes) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform2f(bu.dir, dx, dy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    blurredSigma = sigma;
  };

  const backdropLoc = { src: gl.getUniformLocation(backdropProgram, "uSrc"), res: gl.getUniformLocation(backdropProgram, "uRes") };
  const loc = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    res: loc("uRes"), panel: loc("uPanel"), radius: loc("uRadius"), bezel: loc("uBezel"), thickness: loc("uThickness"),
    n: loc("uN"), dispersion: loc("uDispersion"), blurred: loc("uBlurred"), dpr: loc("uDpr"), snell: loc("uSnell"), fresnel: loc("uFresnel"), light: loc("uLight"), sky: loc("uSky"), tint: loc("uTint"),
  };

  return {
    render(material, panels) {
      validateMaterial(material);
      panels.forEach(validatePanel);
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const sigma = material.blur * dpr;
      const sharp = sigma < 0.5;
      if (!sharp && sigma !== blurredSigma) blurBackdrop(sigma);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);

      gl.useProgram(backdropProgram);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(backdropLoc.src, 0);
      gl.uniform2f(backdropLoc.res, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D, sharp ? texture : passTextures[1]);
      gl.uniform1i(u.blurred, 0);
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.n, material.n);
      gl.uniform1f(u.dispersion, material.dispersion);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1i(u.snell, material.snell ? 1 : 0);
      gl.uniform1i(u.fresnel, material.fresnel ? 1 : 0);
      gl.uniform2f(u.light, material.light.x, material.light.y);
      gl.uniform3f(u.sky, ...material.sky);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
      for (const { x, y, w, h, radius, scale, tint } of panels) {
        const left = Math.floor(x * dpr) - 1;
        const bottom = Math.floor(canvas.height - (y + h) * dpr) - 1;
        gl.scissor(left, bottom, Math.ceil(w * dpr) + 3, Math.ceil(h * dpr) + 3);
        gl.uniform4f(u.panel, x * dpr, y * dpr, w * dpr, h * dpr);
        gl.uniform1f(u.radius, radius * dpr);
        gl.uniform1f(u.bezel, material.bezel * scale * dpr);
        gl.uniform1f(u.thickness, material.thickness * scale * dpr);
        gl.uniform4f(u.tint, ...tint);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
    },
    setBackground: upload,
    dispose() {
      gl.deleteTexture(texture);
      for (const tex of passTextures) gl.deleteTexture(tex);
      for (const fb of framebuffers) gl.deleteFramebuffer(fb);
      gl.deleteProgram(blurProgram);
      gl.deleteProgram(backdropProgram);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    },
  };
}
