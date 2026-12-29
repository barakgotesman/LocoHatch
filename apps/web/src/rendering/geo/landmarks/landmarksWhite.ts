import * as THREE from 'three';
import { cyl, rbox, sphere, ModelBuilder, MOTION, bands } from '../../models/build';

/**
 * Models of the White City district (Dizengoff and Rothschild): a roundabout fountain for the
 * gate, a newspaper kiosk, a balcony block and a street cat. Same conventions as the other map
 * models: merged vertex-colour geometry, base on y = 0, front toward +z, so each one is baked
 * into its region's mesh and adds no draw call.
 */

/** A model split by material: solid paint, plus optional unlit glowing parts. */
export interface WhiteModel {
  solid: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
}

/** Palette: white plaster, balcony shade, kiosk paint, and a few pastel awnings. */
const P = {
  white: '#F6F1E6',
  shade: '#D8D0C0',
  window: '#3F5E78',
  navy: '#1D2B4F',
  blue: '#2F63A8',
  sea: '#2BB7C4',
  water: '#BDE8EE',
  stone: '#E8C794',
  green: '#4E8B4A',
  leaf: '#69A552',
  red: '#D8392F',
  yellow: '#F2B93B',
  mint: '#8FC7B4',
  blush: '#EE9C86',
  wood: '#B9854F',
  cat: '#E39A4B',
  catDark: '#8A5F38',
  lit: '#FFE9B0',
} as const;

/**
 * Build a model from a solid and a glow baker.
 * @param fn - fills the bakers
 * @returns the model
 */
function model(fn: (s: ModelBuilder, g: ModelBuilder) => void): WhiteModel {
  const s = new ModelBuilder(MOTION);
  const g = new ModelBuilder(MOTION);
  fn(s, g);
  return { solid: s.build(), glow: g.empty ? undefined : g.build() };
}

/**
 * A round traffic island with a fountain: low kerb, planted ring, a stacked basin with jets that
 * bob. Sits beside the road at the gate of the district, like the circles on Dizengoff.
 * @returns model, footprint about 1.3 x 1.3
 */
export function roundaboutFountain(): WhiteModel {
  return model((s, g) => {
    s.add(cyl(0.65, 0.68, 0.05, 28), P.shade, { pos: [0, 0.025, 0] });
    s.add(cyl(0.58, 0.58, 0.012, 28), P.green, { pos: [0, 0.056, 0] });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      s.add(sphere(0.06, 6, 4), i % 2 ? P.leaf : P.green, { pos: [Math.cos(a) * 0.5, 0.09, Math.sin(a) * 0.5] }, { sway: 0.02 });
    }
    s.add(cyl(0.34, 0.37, 0.12, 20), P.white, { pos: [0, 0.12, 0] });
    s.add(cyl(0.3, 0.3, 0.012, 20), P.sea, { pos: [0, 0.18, 0] });
    s.add(cyl(0.07, 0.1, 0.22, 10), P.white, { pos: [0, 0.29, 0] });
    s.add(cyl(0.2, 0.06, 0.04, 14), P.white, { pos: [0, 0.42, 0] });
    s.add(cyl(0.17, 0.17, 0.01, 14), P.sea, { pos: [0, 0.445, 0] });
    g.add(cyl(0.012, 0.04, 0.26, 6), P.water, { pos: [0, 0.58, 0] }, { bob: 0.02 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      for (let k = 0; k < 3; k++) {
        const t = k / 2;
        const r = 0.12 + t * 0.14;
        g.add(sphere(0.016, 5, 3), P.water, { pos: [Math.cos(a) * r, 0.5 - t * 0.2 + Math.sin(t * Math.PI) * 0.06, Math.sin(a) * r] }, { bob: 0.012 });
      }
    }
  });
}

/**
 * A pavement kiosk: a small booth with a striped awning, a counter and a rack of papers.
 * @param awning - awning colour (the stripes alternate with white)
 * @returns model, footprint about 0.5 x 0.4
 */
export function kiosk(awning: string): WhiteModel {
  return model((s, g) => {
    s.add(rbox(0.42, 0.3, 0.3, 0.03), P.white, { pos: [0, 0.15, -0.03] });
    s.add(rbox(0.3, 0.1, 0.01, 0.002), P.window, { pos: [0, 0.2, 0.125] });
    s.add(rbox(0.46, 0.03, 0.2, 0.01), P.wood, { pos: [0, 0.255, 0.12] });
    s.add(rbox(0.5, 0.025, 0.3, 0.008), bands(awning, P.white, 0.07, 'x'), { pos: [0, 0.4, 0.04], rot: [0.12, 0, 0] });
    for (const x of [-0.22, 0.22]) s.add(cyl(0.01, 0.01, 0.2, 4), P.navy, { pos: [x, 0.3, 0.18] });
    for (let i = 0; i < 4; i++) s.add(rbox(0.07, 0.09, 0.012, 0.002), [P.red, P.yellow, P.sea, P.blush][i]!, { pos: [-0.12 + i * 0.08, 0.31, 0.19] });
    g.add(sphere(0.02, 5, 4), P.lit, { pos: [0, 0.38, 0.14] });
  });
}

/**
 * A Bauhaus apartment block with deep balconies: white slab, a row of railed balconies per floor,
 * pastel awnings and potted plants.
 * @param floors - number of floors
 * @param awning - awning colour
 * @param w - width
 * @returns model, footprint about w x 0.5
 */
export function balconyBlock(floors: number, awning: string, w: number): WhiteModel {
  return model((s) => {
    const floorH = 0.19;
    const d = 0.44;
    s.add(new THREE.BoxGeometry(w, floors * floorH + 0.1, d), P.white, { pos: [0, (floors * floorH + 0.1) / 2, 0] });
    s.add(new THREE.BoxGeometry(w + 0.04, 0.03, d + 0.04), P.shade, { pos: [0, floors * floorH + 0.115, 0] });
    const cols = Math.max(2, Math.round(w / 0.32));
    for (let f = 0; f < floors; f++) {
      const y = 0.1 + f * floorH;
      for (let c = 0; c < cols; c++) {
        const x = -w / 2 + (w * (c + 0.5)) / cols;
        // Alternate balcony and window so the front reads as a rhythm, not a grid.
        if ((c + f) % 2 === 0) {
          s.add(rbox(w / cols - 0.05, 0.025, 0.14, 0.006), P.white, { pos: [x, y + 0.012, d / 2 + 0.06] });
          s.add(rbox(w / cols - 0.07, 0.07, 0.01, 0.002), P.navy, { pos: [x, y + 0.06, d / 2 + 0.125] });
          s.add(rbox(w / cols - 0.05, 0.02, 0.1, 0.004), awning, { pos: [x, y + 0.155, d / 2 + 0.04], rot: [0.25, 0, 0] });
          s.add(sphere(0.025, 5, 4), P.green, { pos: [x + 0.04, y + 0.05, d / 2 + 0.08] });
        } else {
          s.add(rbox(w / cols - 0.1, 0.09, 0.012, 0.003), P.window, { pos: [x, y + 0.1, d / 2 + 0.005] });
        }
      }
    }
    s.add(rbox(0.18, 0.12, 0.2, 0.02), P.shade, { pos: [w * 0.25, floors * floorH + 0.19, 0] });
  });
}

/**
 * A street cat sitting on a low wall: body, head with ears, tail curled to the side.
 * @param fur - fur colour
 * @returns model, footprint about 0.3 x 0.2
 */
export function wallCat(fur: string = P.cat): WhiteModel {
  return model((s) => {
    s.add(rbox(0.3, 0.07, 0.14, 0.01), P.shade, { pos: [0, 0.035, 0] });
    s.add(sphere(0.05, 7, 5), fur, { pos: [0, 0.115, 0.01] }, { sway: 0.02 });
    s.add(sphere(0.034, 6, 5), fur, { pos: [0.02, 0.17, 0.04] });
    for (const sd of [-1, 1]) s.add(cyl(0, 0.014, 0.03, 3), fur, { pos: [0.02 + sd * 0.02, 0.2, 0.04] });
    s.add(new THREE.TorusGeometry(0.035, 0.009, 4, 8, Math.PI * 1.3), P.catDark, { pos: [-0.06, 0.1, 0.01], rot: [0, 0, 1] }, { sway: 0.04 });
  });
}

/** Every White City model by name. */
export const WHITE_LANDMARKS = { roundaboutFountain, kiosk, balconyBlock, wallCat } as const;
