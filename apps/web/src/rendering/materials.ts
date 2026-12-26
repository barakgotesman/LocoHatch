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
export const foodMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0, emissive: new THREE.Color('#3A1C0C'), emissiveIntensity: 0.4 });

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

/**
 * Bulbs, lamp glass and neon: unlit, per-vertex colors, bypasses tone mapping so they read as
 * light sources and keep their saturation.
 */
export const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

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
 * Floor, one tile per grid cell. The "tile" style is a two-tone checker where every tile has a
 * bevel, a small diamond inlay in the opposite tone and corner studs, so the floor reads as a
 * designed pattern rather than a printed checker. The "plank" style is warm wood boards.
 * @param theme - theme whose floor colors and style to use
 * @returns a texture meant to repeat once per 2x2 tiles (tile) or per 2 tiles of boards (plank)
 */
export function floorTexture(theme: Theme): THREE.CanvasTexture {
  let tex = floorTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(512, (ctx, s) => {
      const h = s / 2;
      const rnd = decoRandom(5);
      if (theme.floorStyle === 'plank') {
        // Four boards per tile row, staggered joints, each board a slightly different tone.
        const bh = s / 8;
        for (let r = 0; r < 8; r++) {
          let x = -(rnd() * s * 0.5);
          while (x < s) {
            const w = s * (0.4 + rnd() * 0.3);
            ctx.fillStyle = rnd() > 0.5 ? theme.floorA : theme.floorB;
            ctx.globalAlpha = 0.75 + rnd() * 0.25;
            ctx.fillRect(x, r * bh, w, bh);
            ctx.globalAlpha = 1;
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(x, r * bh, w, 3);
            ctx.fillStyle = 'rgba(60,25,5,0.35)';
            ctx.fillRect(x + w - 2, r * bh, 3, bh);
            ctx.fillRect(x, r * bh + bh - 2, w, 3);
            ctx.strokeStyle = 'rgba(90,45,10,0.12)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            const gy = r * bh + bh * (0.3 + rnd() * 0.4);
            ctx.moveTo(x + 6, gy);
            ctx.bezierCurveTo(x + w * 0.3, gy - 4, x + w * 0.6, gy + 4, x + w - 6, gy);
            ctx.stroke();
            x += w;
          }
        }
        return;
      }
      for (let i = 0; i < 4; i++) {
        const a = i === 0 || i === 3;
        const base = a ? theme.floorA : theme.floorB;
        const inlay = a ? theme.floorB : theme.floorA;
        const ox = (i % 2) * h;
        const oy = Math.floor(i / 2) * h;
        ctx.fillStyle = base;
        ctx.fillRect(ox, oy, h, h);
        // Bevel: bright top-left, soft shadow bottom-right.
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(ox + 3, oy + 3, h - 6, 5);
        ctx.fillRect(ox + 3, oy + 3, 5, h - 6);
        ctx.fillStyle = 'rgba(120,70,40,0.18)';
        ctx.fillRect(ox + 3, oy + h - 9, h - 6, 6);
        ctx.fillRect(ox + h - 9, oy + 3, 6, h - 6);
        // Diamond inlay with a thin outline.
        ctx.beginPath();
        ctx.moveTo(ox + h / 2, oy + 36);
        ctx.lineTo(ox + h - 36, oy + h / 2);
        ctx.lineTo(ox + h / 2, oy + h - 36);
        ctx.lineTo(ox + 36, oy + h / 2);
        ctx.closePath();
        ctx.fillStyle = inlay;
        ctx.fill();
        ctx.strokeStyle = 'rgba(140,80,40,0.25)';
        ctx.lineWidth = 3;
        ctx.stroke();
        // Corner studs.
        ctx.fillStyle = inlay;
        for (const [dx, dy] of [[22, 22], [h - 22, 22], [22, h - 22], [h - 22, h - 22]] as const) {
          ctx.beginPath();
          ctx.arc(ox + dx, oy + dy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let n = 0; n < 60; n++) {
          ctx.fillStyle = `rgba(90,50,20,${(rnd() * 0.06).toFixed(3)})`;
          ctx.fillRect(ox + rnd() * h, oy + rnd() * h, 3, 3);
        }
      }
      // Grout.
      ctx.strokeStyle = 'rgba(150,95,60,0.55)';
      ctx.lineWidth = 4;
      for (const p of [0, h, s]) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, s);
        ctx.moveTo(0, p);
        ctx.lineTo(s, p);
        ctx.stroke();
      }
    });
    floorTextures.set(theme, tex);
  }
  return tex;
}

const rugTextures = new WeakMap<Theme, THREE.CanvasTexture>();
/**
 * Runner rug: bold body color, double border and a row of diamonds. Stretched over one rectangle
 * (no repeat), so its pattern is authored at full size.
 * @param theme - theme whose rug colors to use
 * @returns a non-repeating texture
 */
export function rugTexture(theme: Theme): THREE.CanvasTexture {
  let tex = rugTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(256, (ctx, s) => {
      ctx.fillStyle = theme.rug;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = theme.rugTrim;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, s - 20, s - 20);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.strokeRect(28, 28, s - 56, s - 56);
      ctx.fillStyle = theme.rugTrim;
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          if ((i + j) % 2) continue;
          const cx = 56 + i * ((s - 112) / 4);
          const cy = 56 + j * ((s - 112) / 4);
          ctx.beginPath();
          ctx.moveTo(cx, cy - 14);
          ctx.lineTo(cx + 14, cy);
          ctx.lineTo(cx, cy + 14);
          ctx.lineTo(cx - 14, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    rugTextures.set(theme, tex);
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
 * Paving: warm bricks in running bond with per-brick tone variation, so the sidewalk is a
 * pattern and not a flat grey.
 * @param theme - theme whose sidewalk color to use
 * @returns a repeating texture, one 2x2 brick block per repeat
 */
export function sidewalkTexture(theme: Theme): THREE.CanvasTexture {
  let tex = sidewalkTextures.get(theme);
  if (!tex) {
    tex = canvasTexture(128, (ctx, s) => {
      ctx.fillStyle = theme.sidewalk;
      ctx.fillRect(0, 0, s, s);
      const rnd = decoRandom(13);
      const rows = 4;
      const bh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 2; c++) {
          const x = c * (s / 2) + (r % 2 ? s / 4 : 0) - s / 4;
          ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,170,120,0.22)' : 'rgba(255,255,255,0.28)';
          ctx.fillRect(x + 2, r * bh + 2, s / 2 - 4, bh - 4);
          ctx.fillRect(x + s + 2, r * bh + 2, s / 2 - 4, bh - 4);
        }
      }
      ctx.strokeStyle = 'rgba(150,100,70,0.35)';
      ctx.lineWidth = 3;
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * bh);
        ctx.lineTo(s, r * bh);
        ctx.stroke();
        for (let c = 0; c <= 2; c++) {
          const x = c * (s / 2) + (r % 2 ? s / 4 : 0);
          ctx.beginPath();
          ctx.moveTo(x, r * bh);
          ctx.lineTo(x, (r + 1) * bh);
          ctx.stroke();
        }
      }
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
