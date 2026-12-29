import * as THREE from 'three';
import { decoRandom } from '../../rendering/models/build';
import { CAMPAIGN_SLOT_COUNT } from '@loco/shared';

/**
 * Materials of the road-trip map. Few on purpose: every prop on the map shares one material, so
 * the draw call count is set by how many meshes we merge into, not by how many props exist.
 * Textures are drawn into canvases at startup (no downloaded art).
 */

/** Seconds of map animation; frozen under reduced motion. Shared by every moving shader. */
export const mapTime = { value: 0 };

/**
 * Patch a standard material so it reads the baker's `motion` attribute: sway in x/z, bob in y.
 * @param mat - material to patch
 * @param key - shader cache key
 * @returns the same material
 */
function withMotion<T extends THREE.Material>(mat: T, key: string): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mapTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 motion;\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Two detuned sines per axis read as wind, not as a metronome.
        float mPh = motion.z;
        transformed.x += (sin(uTime * 1.7 + mPh) + 0.4 * sin(uTime * 3.1 + mPh * 2.3)) * motion.x;
        transformed.z += cos(uTime * 1.3 + mPh * 1.7) * motion.x * 0.5;
        transformed.y += sin(uTime * 1.9 + mPh) * motion.y;`,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Every prop, the terrain dressing and the road: matte paint with vertex colors and motion. */
export const propMat = withMotion(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 }), 'map-prop');

/** The road: vertex colors, double-sided for the same reason as the terrain. */
export const roadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });

/** Glossy toy plastic: level tokens, cars, the truck. */
export const glossMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 });

/** Glowing bulbs, lanterns and windows: unlit so they read as light sources. Not the kitchen's `glowMat` (rendering/materials.ts): this one uses vertex colors and the map sway shader. */
export const mapGlowMat = withMotion(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 'map-glow');

/**
 * Canvas texture helper.
 * @param size - side in px
 * @param draw - painter
 * @returns repeating sRGB texture
 */
function canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ground pattern kinds. */
export const GROUND = { sand: 'sand', paving: 'paving' } as const;
export type GroundKind = (typeof GROUND)[keyof typeof GROUND];

/** UV inside every ground texture's reserved pure-white patch; walls sample it to keep their vertex colors. */
export const PLAIN_UV: [number, number] = [0.03, 0.97];

/**
 * Near-white detail pattern multiplied over a region's vertex colors.
 * @param kind - pattern
 * @returns texture; its top-left corner is pure white (see PLAIN_UV)
 */
function groundTexture(kind: GroundKind): THREE.CanvasTexture {
  return canvasTex(256, (ctx, s) => {
    const rnd = decoRandom(kind.length * 31 + 7);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, s, s);
    if (kind === GROUND.sand) {
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(160,100,30,0.11)' : 'rgba(255,255,255,0.6)';
        ctx.fillRect(rnd() * s, rnd() * s, 2, 2);
      }
      ctx.strokeStyle = 'rgba(170,110,40,0.12)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const y0 = (i + 0.5) * (s / 8);
        ctx.beginPath();
        for (let x = 0; x <= s; x += 8) ctx.lineTo(x, y0 + Math.sin((x / s) * Math.PI * 4 + i) * 5);
        ctx.stroke();
      }
    } else {
      // Pale square pavers with thin grout and slight tone changes.
      const n = 8;
      const c = s / n;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          ctx.fillStyle = `rgba(90,70,40,${(0.02 + rnd() * 0.1).toFixed(2)})`;
          ctx.fillRect(x * c + 1, y * c + 1, c - 2, c - 2);
          ctx.fillStyle = 'rgba(90,70,40,0.16)';
          ctx.fillRect(x * c, y * c, c, 1);
          ctx.fillRect(x * c, y * c, 1, c);
        }
      }
    }
    // Reserved plain patch for walls (PLAIN_UV); keep last so nothing paints over it.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 20, 20);
  });
}

const groundMats = new Map<GroundKind, THREE.MeshStandardMaterial>();
/**
 * Terrain material for a region: vertex colors times its ground pattern.
 * @param kind - region pattern
 * @returns cached material
 */
export function groundMat(kind: GroundKind): THREE.MeshStandardMaterial {
  let m = groundMats.get(kind);
  if (!m) {
    // Double-sided: hand-built walls may wind either way, and the shader flips back-face normals.
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    if (typeof document !== 'undefined') m.map = groundTexture(kind);
    groundMats.set(kind, m);
  }
  return m;
}

/** Sea: depth colors come from vertex colors; ripple lines drift across (map offset). */
export const waterMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05 });

/** Water ripple texture, animated by offset. */
export const waterTexture: THREE.CanvasTexture | null =
  typeof document === 'undefined'
    ? null
    : canvasTex(256, (ctx, s) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, s, s);
        const rnd = decoRandom(21);
        ctx.fillStyle = 'rgba(10,70,120,0.10)';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 40; i++) {
          const x = rnd() * s;
          const y = rnd() * s;
          const w = 14 + rnd() * 30;
          ctx.strokeStyle = `rgba(255,255,255,${(0.35 + rnd() * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + w / 2, y - 5, x + w, y);
          ctx.stroke();
        }
      });
if (waterTexture) {
  waterMat.map = waterTexture;
  waterTexture.repeat.set(6, 18);
}

/**
 * Cumulus shading: lit warm-white tops, cool sea-grey undersides and a soft bright rim toward
 * the camera. A small custom shader (instead of a lit material) keeps clouds bright and puffy
 * whatever the scene lights do, and shades the underside without needing a shadow pass.
 */
export const cloudMat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTop: { value: new THREE.Color('#FFFFFF') },
      uMid: { value: new THREE.Color('#EEF0F0') },
      uBottom: { value: new THREE.Color('#A8BACB') },
    },
  ]),
  fog: true,
  // Thin haze: the pad and the landmarks behind it stay visible; the padlock says "locked".
  transparent: true,
  vertexShader: /* glsl */ `
    varying vec3 vN;
    varying vec3 vView;
    #include <fog_pars_vertex>
    void main() {
      mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = modelMatrix * instanceMatrix;
      #endif
      vec4 wp = m * vec4(position, 1.0);
      vN = normalize(mat3(m) * normal);
      vView = normalize(cameraPosition - wp.xyz);
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uTop;
    uniform vec3 uMid;
    uniform vec3 uBottom;
    varying vec3 vN;
    varying vec3 vView;
    #include <fog_pars_fragment>
    void main() {
      vec3 n = normalize(vN);
      // Light comes from the upper left; the underside falls into a cool shadow.
      float lit = dot(n, normalize(vec3(-0.45, 1.0, 0.25))) * 0.5 + 0.5;
      vec3 col = mix(uBottom, uMid, smoothstep(0.2, 0.7, lit));
      col = mix(col, uTop, smoothstep(0.72, 0.98, lit));
      float rim = pow(1.0 - max(dot(n, normalize(vView)), 0.0), 3.0);
      col += rim * 0.18;
      gl_FragColor = vec4(col, 0.72);
      #include <fog_fragment>
    }`,
});

/** Atlas cells: 0-19 are the numbers 1-20 (one per campaign slot), LOCK_CELL is a padlock. */
const ATLAS_COLS = 7;
export const LOCK_CELL = CAMPAIGN_SLOT_COUNT;
/** First of the street-sign plate numbers (White City tokens): one per campaign slot after the padlock. */
export const SIGN_CELL0 = LOCK_CELL + 1;

/**
 * Token faces: cream disc, chunky outlined number (or a padlock), drawn once into a 7x7 atlas (coin numbers, padlock, sign-plate numbers).
 * @returns texture
 */
function tokenAtlas(): THREE.CanvasTexture {
  const size = 896;
  const cell = size / ATLAS_COLS;
  const t = canvasTex(size, (ctx) => {
    for (let i = 0; i < ATLAS_COLS * ATLAS_COLS; i++) {
      const cx = (i % ATLAS_COLS) * cell + cell / 2;
      const cy = Math.floor(i / ATLAS_COLS) * cell + cell / 2;
      ctx.fillStyle = '#FFF7E6';
      ctx.beginPath();
      ctx.arc(cx, cy, cell / 2, 0, Math.PI * 2);
      ctx.fill();
      // Inner groove ring, like a pressed coin.
      ctx.strokeStyle = 'rgba(120,70,20,0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, cell / 2 - 12, 0, Math.PI * 2);
      ctx.stroke();
      if (i >= SIGN_CELL0 && i < SIGN_CELL0 + CAMPAIGN_SLOT_COUNT) {
        // Tel Aviv street-sign plate: a blue enamel plate with a white inner border and number.
        ctx.fillStyle = '#1F4E8C';
        ctx.beginPath();
        ctx.roundRect(cx - 54, cy - 40, 108, 80, 10);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(cx - 48, cy - 34, 96, 68, 6);
        ctx.stroke();
        ctx.font = `900 ${i - SIGN_CELL0 >= 9 ? 52 : 62}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(i - SIGN_CELL0 + 1), cx, cy + 3);
      } else if (i < LOCK_CELL) {
        ctx.font = `900 ${i >= 9 ? 66 : 82}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeText(String(i + 1), cx, cy + 5);
        ctx.fillStyle = '#1D2B4F';
        ctx.fillText(String(i + 1), cx, cy + 5);
      } else if (i === LOCK_CELL) {
        ctx.fillStyle = '#6B6F86';
        ctx.strokeStyle = '#6B6F86';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.arc(cx, cy - 8, 17, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(cx - 28, cy - 8, 56, 40, 8);
        ctx.fill();
        ctx.fillStyle = '#FFF7E6';
        ctx.fillRect(cx - 4, cy + 4, 8, 14);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

/** Token face material; each instance picks its atlas cell through the `cell` attribute. */
export const faceMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0, alphaTest: 0.4 });
if (typeof document !== 'undefined') faceMat.map = tokenAtlas();
faceMat.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float cell;')
    .replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      // Canvas rows run top-down while texture v runs bottom-up, hence the flip.
      vMapUv = (vMapUv + vec2(mod(cell, ${ATLAS_COLS}.0), ${ATLAS_COLS - 1}.0 - floor(cell / ${ATLAS_COLS}.0))) / ${ATLAS_COLS}.0;`,
    );
};
faceMat.customProgramCacheKey = () => 'map-face';
