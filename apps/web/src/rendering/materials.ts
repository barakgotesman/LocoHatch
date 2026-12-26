import * as THREE from 'three';
import type { Theme } from './theme';
import { decoRandom } from './models/build';

/**
 * Shared materials and procedural textures. Everything is drawn into canvases at startup, so
 * the game ships no binary art and loads fast on 4G. Materials are module-level singletons:
 * one material per surface type keeps state changes and shader variants low.
 */

/**
 * Make a canvas texture from a 2D drawing routine.
 * @param size - canvas side in pixels (power of two so mipmaps work everywhere)
 * @param draw - paints the canvas
 * @param srgb - true for color maps, false for data maps (roughness, bump)
 * @returns a repeating texture
 */
function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, srgb = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  // Anisotropic filtering is costly on low-end GPUs and software GL; the camera angle is steep
  // enough that plain mipmapping looks fine.
  tex.anisotropy = 1;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Light grain overlay, multiplied with vertex colors (so it must stay close to white).
 * @param ctx - canvas
 * @param size - canvas side
 * @param count - number of streaks
 * @param alpha - maximum darkening
 * @param horizontal - streak direction
 * @param seed - decoration seed
 */
function streaks(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number, horizontal: boolean, seed: number): void {
  const rnd = decoRandom(seed);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const p = rnd() * size;
    const w = 0.5 + rnd() * 2;
    ctx.fillStyle = `rgba(0,0,0,${(rnd() * alpha).toFixed(3)})`;
    if (horizontal) ctx.fillRect(0, p, size, w);
    else ctx.fillRect(p, 0, w, size);
  }
}

let woodTex: THREE.CanvasTexture | null = null;
/** Wood grain: wavy darker lines, used by crates, boards and benches. */
function woodTexture(): THREE.CanvasTexture {
  woodTex ??= canvasTexture(256, (ctx, s) => {
    streaks(ctx, s, 40, 0.12, true, 7);
    const rnd = decoRandom(11);
    ctx.strokeStyle = 'rgba(80,40,10,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const y0 = rnd() * s;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 8) ctx.lineTo(x, y0 + Math.sin(x / 30 + i) * 6);
      ctx.stroke();
    }
  });
  return woodTex;
}

let steelTex: THREE.CanvasTexture | null = null;
/** Brushed steel: fine horizontal hairlines. */
function steelTexture(): THREE.CanvasTexture {
  steelTex ??= canvasTexture(256, (ctx, s) => streaks(ctx, s, 120, 0.04, true, 3));
  return steelTex;
}

/** Painted, plastic and fabric surfaces: everything matte. */
export const matteMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });

/** Stainless steel: counters, grill and fryer bodies, the hatch ledge. */
export const steelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.55 });

/** Wood: crates, the cutting board, benches. */
export const woodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });

/** Food: slightly glossy so it pops next to the matte environment. */
export const foodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });

/**
 * Food pulled inside its golden window glows gold. A second material (instead of per-item
 * uniforms) keeps every food item to exactly one draw call.
 */
export const foodPerfectMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.5,
  emissive: new THREE.Color('#FFC857'),
  emissiveIntensity: 0.35,
});

/**
 * Lights and glowing surfaces (grill heat, fryer oil). Basic material so it reads as a light
 * source under any lighting; instance colors tint it per station.
 */
export const glowMat = new THREE.MeshBasicMaterial({ toneMapped: false });

/** Steam and smoke puffs. Instance colors pick white steam or dark smoke. */
export const puffMat = new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.75, depthWrite: false });

// Textures need a document; guard so importing this module in a non-DOM context never throws.
if (typeof document !== 'undefined') {
  woodMat.map = woodTexture();
  steelMat.map = steelTexture();
}

/** Material slots a model can use; a merged model has one geometry per slot. */
export const MAT = { matte: 'matte', steel: 'steel', wood: 'wood' } as const;
export type MatKey = (typeof MAT)[keyof typeof MAT];
/** Every slot, in draw order. */
export const MAT_KEYS: readonly MatKey[] = [MAT.matte, MAT.steel, MAT.wood];

/** Look-up from slot name to shared material. */
export const MATERIALS: Record<MatKey, THREE.MeshStandardMaterial> = { [MAT.matte]: matteMat, [MAT.steel]: steelMat, [MAT.wood]: woodMat };

const floorTextures = new WeakMap<Theme, THREE.CanvasTexture>();
/**
 * Two-tone checker floor with grout lines and soft speckle, one tile per grid cell.
 * @param theme - theme whose floor colors to use
 * @returns a texture meant to repeat once per tile
 */
export function floorTexture(theme: Theme): THREE.CanvasTexture {
  let tex = floorTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(256, (ctx, s) => {
      const h = s / 2;
      // A 2x2 checker in one texture; the floor repeats it every two tiles.
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = (i === 0 || i === 3) ? theme.floorA : theme.floorB;
        ctx.fillRect((i % 2) * h, Math.floor(i / 2) * h, h, h);
      }
      const rnd = decoRandom(5);
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = `rgba(0,0,0,${(rnd() * 0.05).toFixed(3)})`;
        ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
      }
      ctx.strokeStyle = 'rgba(40,40,60,0.22)';
      ctx.lineWidth = 3;
      for (const p of [0, h, s]) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, s);
        ctx.moveTo(0, p);
        ctx.lineTo(s, p);
        ctx.stroke();
      }
      // Soft bevel highlight on each tile so the floor does not look printed.
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      for (const ox of [0, h]) for (const oy of [0, h]) ctx.strokeRect(ox + 4, oy + 4, h - 8, h - 8);
    });
    floorTextures.set(theme, tex);
  }
  return tex;
}

const streetTextures = new WeakMap<Theme, THREE.CanvasTexture>();
/**
 * Asphalt with speckle and a faded lane marking.
 * @param theme - theme whose street color to use
 * @returns a repeating texture
 */
export function streetTexture(theme: Theme): THREE.CanvasTexture {
  let tex = streetTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(256, (ctx, s) => {
      ctx.fillStyle = theme.street;
      ctx.fillRect(0, 0, s, s);
      const rnd = decoRandom(9);
      for (let i = 0; i < 1400; i++) {
        const light = rnd() > 0.5;
        ctx.fillStyle = light ? `rgba(255,255,255,${(rnd() * 0.08).toFixed(3)})` : `rgba(0,0,0,${(rnd() * 0.1).toFixed(3)})`;
        ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
      }
    });
    streetTextures.set(theme, tex);
  }
  return tex;
}

const sidewalkTextures = new WeakMap<Theme, THREE.CanvasTexture>();
/**
 * Square paving slabs.
 * @param theme - theme whose sidewalk color to use
 * @returns a repeating texture, one slab per repeat
 */
export function sidewalkTexture(theme: Theme): THREE.CanvasTexture {
  let tex = sidewalkTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(128, (ctx, s) => {
      ctx.fillStyle = theme.sidewalk;
      ctx.fillRect(0, 0, s, s);
      const rnd = decoRandom(13);
      for (let i = 0; i < 200; i++) {
        ctx.fillStyle = `rgba(0,0,0,${(rnd() * 0.06).toFixed(3)})`;
        ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, s, s);
    });
    sidewalkTextures.set(theme, tex);
  }
  return tex;
}

const awningTextures = new WeakMap<Theme, THREE.CanvasTexture>();
/**
 * Striped awning canvas in the accent color and white.
 * @param theme - theme whose accent to use
 * @returns a texture with eight stripes across its width
 */
export function awningTexture(theme: Theme): THREE.CanvasTexture {
  let tex = awningTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(256, (ctx, s) => {
      const w = s / 8;
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? theme.accent : '#FFFFFF';
        ctx.fillRect(i * w, 0, w, s);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 0; y < s; y += 6) ctx.fillRect(0, y, s, 1);
    });
    awningTextures.set(theme, tex);
  }
  return tex;
}
