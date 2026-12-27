import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The 3D wordmark. No font file is downloaded: every letter is a flat shape (condensed, with the
 * poster's rounded and square-cut corners) pushed out into a bevelled block. Only the six glyphs
 * the title needs exist.
 */

/** Stroke thickness of every letter, in letter-heights (letters are 1 high). */
const STROKE = 0.24;
/** Space between letters before the line is stretched to its target width. */
const GAP = 0.1;
/** How far each letter is extruded. */
const DEPTH = 0.55;

interface Glyph {
  /** Width in letter-heights. */
  width: number;
  /** The outline, with its holes. */
  shape: () => THREE.Shape;
}

/**
 * Trace a rounded rectangle onto a path.
 * @param p - shape or hole to draw on
 * @param x - left
 * @param y - bottom
 * @param w - width
 * @param h - height
 * @param r - corner radius
 */
function rounded(p: THREE.Path, x: number, y: number, w: number, h: number, r: number): void {
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
}

/**
 * A closed straight-edged shape.
 * @param pts - corners in order
 * @returns the shape
 */
function poly(pts: readonly [number, number][]): THREE.Shape {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  return s;
}

const T = STROKE;

const GLYPHS: Record<string, Glyph> = {
  L: { width: 0.66, shape: () => poly([[0, 0], [0.66, 0], [0.66, T], [T, T], [T, 1], [0, 1]]) },
  H: {
    width: 0.86,
    shape: () => poly([[0, 0], [T, 0], [T, 0.4], [0.86 - T, 0.4], [0.86 - T, 0], [0.86, 0], [0.86, 1], [0.86 - T, 1], [0.86 - T, 0.6], [T, 0.6], [T, 1], [0, 1]]),
  },
  T: {
    width: 0.86,
    shape: () => poly([[0, 1], [0.86, 1], [0.86, 1 - T], [0.43 + T / 2, 1 - T], [0.43 + T / 2, 0], [0.43 - T / 2, 0], [0.43 - T / 2, 1 - T], [0, 1 - T]]),
  },
  A: {
    width: 0.88,
    shape: () => {
      const s = poly([[0, 0], [0, 0.72], [0.2, 1], [0.68, 1], [0.88, 0.72], [0.88, 0], [0.88 - T, 0], [0.88 - T, 0.36], [T, 0.36], [T, 0]]);
      // The counter of the A: the little window above the crossbar.
      const hole = new THREE.Path();
      hole.moveTo(T, 0.52).lineTo(0.88 - T, 0.52).lineTo(0.88 - T, 0.76).lineTo(T, 0.76).closePath();
      s.holes.push(hole);
      return s;
    },
  },
  O: {
    width: 0.86,
    shape: () => {
      const s = new THREE.Shape();
      rounded(s, 0, 0, 0.86, 1, 0.34);
      const hole = new THREE.Path();
      rounded(hole, T, T, 0.86 - 2 * T, 1 - 2 * T, 0.16);
      s.holes.push(hole);
      return s;
    },
  },
  C: {
    width: 0.86,
    shape: () => {
      const w = 0.86;
      const r = 0.34;
      const ri = 0.14;
      const s = new THREE.Shape();
      s.moveTo(w, 1).lineTo(r, 1).quadraticCurveTo(0, 1, 0, 1 - r).lineTo(0, r).quadraticCurveTo(0, 0, r, 0).lineTo(w, 0);
      s.lineTo(w, 0.27).lineTo(T + ri, 0.27).quadraticCurveTo(T, 0.27, T, 0.27 + ri).lineTo(T, 0.73 - ri).quadraticCurveTo(T, 0.73, T + ri, 0.73).lineTo(w, 0.73);
      s.closePath();
      return s;
    },
  },
};

/**
 * One line of the logo as a single geometry (two material groups: 0 = front and back faces,
 * 1 = the sides), left edge at x = 0, baseline at y = 0, stretched to an exact width the way the
 * flat wordmark spans both words to one width.
 * @param word - letters, each one of L O C H A T
 * @param width - total width the line is stretched to
 * @param opts - `grow` fattens every letter outward (for the sticker outline behind), `depth` is the
 *   extrusion, `back` moves the block further behind the letters
 * @returns merged geometry, 1 tall
 */
export function buildLogoLine(word: string, width: number, opts: { grow?: number; depth?: number; back?: number } = {}): THREE.BufferGeometry {
  const { grow = 0, depth = DEPTH, back = 0 } = opts;
  const glyphs = [...word].map((ch) => {
    const g = GLYPHS[ch];
    if (!g) throw new Error(`logo3d: no glyph for "${ch}"`);
    return g;
  });
  const total = glyphs.reduce((n, g) => n + g.width, 0) + GAP * (glyphs.length - 1);
  const stretch = width / total;
  let x = 0;
  const parts = glyphs.map((g) => {
    const geo = new THREE.ExtrudeGeometry(g.shape(), {
      depth,
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.035 + grow,
      bevelSegments: 2,
    });
    // Stretch only along x: letters get wider, the depth and the height stay as modelled.
    geo.scale(stretch, 1, 1);
    geo.translate(x * stretch, 0, -DEPTH / 2 - back);
    x += g.width + GAP;
    return geo;
  });
  // ExtrudeGeometry is not indexed and carries two groups (faces, sides). Merging with
  // useGroups would give every letter its own material slot, so the groups are rebuilt by hand:
  // each letter's two ranges, shifted to where its vertices landed.
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('logo3d: letters could not be merged');
  let offset = 0;
  for (const part of parts) {
    for (const g of part.groups) merged.addGroup(offset + g.start, g.count, g.materialIndex ?? 0);
    offset += part.attributes.position!.count;
    part.dispose();
  }
  return merged;
}

/**
 * A four-pointed sparkle, flat and slightly extruded, for the ornaments around the logo.
 * @param r - tip distance from the centre
 * @returns the sparkle geometry, centred on the origin
 */
export function buildSparkle(r: number): THREE.BufferGeometry {
  const pinch = r * 0.22;
  const s = new THREE.Shape();
  s.moveTo(0, r).lineTo(pinch, pinch).lineTo(r, 0).lineTo(pinch, -pinch).lineTo(0, -r).lineTo(-pinch, -pinch).lineTo(-r, 0).lineTo(-pinch, pinch).closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.25, bevelEnabled: false });
  g.translate(0, 0, -r * 0.125);
  return g;
}

/**
 * A soft radial glow texture (white centre fading to transparent), tinted by the material colour.
 * @returns a small canvas texture, shared by the halo behind the logo
 */
export function buildGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
