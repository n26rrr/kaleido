// Playful outlines for artwork, in the spirit of Material 3 Expressive. They all have the same
// number of points, so CSS can morph any one into any other. Set once as variables on :root
// (--shape-cookie and so on) for clip-path.
const POINTS = 180;

const outline = (r: (a: number) => number) => {
  const pts = Array.from({ length: POINTS }, (_, i) => {
    const a = (i / POINTS) * Math.PI * 2;
    const d = r(a) * 50;
    return `${(50 + Math.cos(a) * d).toFixed(2)}% ${(50 + Math.sin(a) * d).toFixed(2)}%`;
  });
  return `polygon(${pts.join(',')})`;
};
/** A circle with `n` bumps, `depth` deep. */
const bumps = (n: number, depth: number, turn = 0) => outline((a) => 1 - depth + depth * Math.cos(n * a + turn));
/** A square whose corners get rounder as `n` goes down. */
const square = (n: number) => outline((a) => (Math.abs(Math.cos(a)) ** n + Math.abs(Math.sin(a)) ** n) ** (-1 / n));

export const SHAPES = {
  square: square(9),
  cookie: bumps(9, 0.05),
  scallop: bumps(12, 0.04),
  flower: bumps(6, 0.075),
  clover: bumps(4, 0.12),
  sun: bumps(16, 0.035),
} as const;
export type ShapeName = keyof typeof SHAPES;

/** `sharp`: a theme with square corners keeps everything square. */
export function installShapes(sharp: boolean, root = document.documentElement) {
  const plain = square(60);
  for (const [name, path] of Object.entries(SHAPES)) root.style.setProperty(`--shape-${name}`, sharp ? plain : path);
}
