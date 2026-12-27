export type Shape = { w: number; h: number; radius: number };

/** Design sizes in CSS px. All are rounded rectangles, so one distance field in the shader draws every one. */
export const SHAPES = {
  rectangle: { w: 360, h: 200, radius: 44 },
  capsule: { w: 340, h: 112, radius: 56 },
  circle: { w: 220, h: 220, radius: 110 },
  square: { w: 220, h: 220, radius: 50 },
} as const satisfies Record<string, Shape>;

export type ShapeName = keyof typeof SHAPES;

export function isShapeName(value: string): value is ShapeName {
  return Object.hasOwn(SHAPES, value);
}

/** The shape at its design size, or scaled down whole to fit maxW × maxH; never scaled up. */
export function fitShape(shape: Shape, maxW: number, maxH: number): Shape {
  if (!(Number.isFinite(maxW) && Number.isFinite(maxH) && maxW > 0 && maxH > 0)) {
    throw new RangeError(`fitShape: stage must be positive and finite, got ${maxW}×${maxH}`);
  }
  const scale = Math.min(1, maxW / shape.w, maxH / shape.h);
  return { w: shape.w * scale, h: shape.h * scale, radius: shape.radius * scale };
}

/** The shape enlarged or shrunk by factor, corners included, so it keeps its look. */
export function scaleShape(shape: Shape, factor: number): Shape {
  if (!(Number.isFinite(factor) && factor > 0))
    throw new RangeError(`scaleShape: factor must be positive and finite, got ${factor}`);
  return { w: shape.w * factor, h: shape.h * factor, radius: shape.radius * factor };
}
