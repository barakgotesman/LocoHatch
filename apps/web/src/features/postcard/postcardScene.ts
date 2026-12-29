import * as THREE from 'three';
import { POSTCARD_SIZE, choosePoses, getLevel, getLevelEnv, seedFromText } from '@loco/shared';
import type { PostcardChef, PostcardSpec } from '@loco/shared';
import { lampMat, matteMat } from '../../rendering/materials';
import { levelTheme } from '../../rendering/env/levelTheme';
import { envLayout } from '../../rendering/env/layout';
import { buildScenery } from '../../rendering/env/scenery';
import { buildFoodTruckBody, buildFoodTruckChrome, buildFoodTruckGlass, buildFoodTruckLamps, truckMaterials } from '../../rendering/models/foodTruckGeo';
import { chefGeometry } from '../../rendering/models/characters';
import { ensureFont, paintPostcard } from './postcardPaint';
import { DEFAULT_CHEF_EXTENT, TRUCK_YAW, TRUCK_Z, placeChefs, postcardCamera } from './postcardFraming';
import type { ChefExtent } from './postcardFraming';

/**
 * The postcard's own tiny 3D scene, drawn once into an offscreen canvas and never on screen:
 * the real truck and chef models, the stop's street scenery, and its sky and light. No shadows,
 * weather or people, so it is about 20 draw calls. It is built imperatively (no React tree) so
 * it can run without mounting a Canvas, and it lives in its own lazy chunk.
 */

/** Soft round shadow under each chef. */
const SHADOW_COLOR = '#111A33';
const SHADOW_OPACITY = 0.28;

/**
 * A chef geometry's size at scale 1, for the framing helper.
 * @param geo - the chef's geometry, feet at y = 0
 * @returns half the widest reach and the height
 */
function extentOf(geo: THREE.BufferGeometry): ChefExtent {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  if (!b) return DEFAULT_CHEF_EXTENT;
  const reach = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z));
  return { halfWidth: reach, height: b.max.y };
}

/** What a finished render reports. */
export interface PostcardRender {
  blob: Blob;
  /** Draw calls the 3D pass used (budget: under 100). */
  drawCalls: number;
}

/** A reusable renderer; keep one per open sheet and dispose it when the sheet closes. */
export interface PostcardRenderer {
  /**
   * Draw a postcard.
   * @param spec - stop, stars, seed, retake counter and frame
   * @param chefs - the chefs to show, in seat order
   */
  render(spec: PostcardSpec, chefs: readonly PostcardChef[]): Promise<PostcardRender>;
  /** Free the GL context and geometry. */
  dispose(): void;
}

/**
 * Encode a canvas as PNG. `toBlob` is async and can return null on memory pressure (iOS Safari),
 * so fall back to the data URL.
 * @param canvas - the finished picture
 * @returns the PNG
 */
function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) return resolve(b);
      try {
        const [, data] = canvas.toDataURL('image/png').split(',');
        const bin = atob(data ?? '');
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: 'image/png' }));
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Could not encode the postcard'));
      }
    }, 'image/png');
  });
}

/**
 * Create the renderer. The WebGL canvas keeps its buffer (preserveDrawingBuffer) so copying it
 * into the 2D canvas works on iOS Safari and Android Chrome even if the copy happens a frame
 * after the draw; the context is released on dispose, because iOS allows very few at once.
 * @returns a renderer
 */
export function createPostcardRenderer(): PostcardRenderer {
  const { width, height } = POSTCARD_SIZE;
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'default' });
  // One device pixel per picture pixel: the output size is fixed and must not follow the screen.
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;

  const owned: THREE.BufferGeometry[] = [];
  const truckGeos = [buildFoodTruckBody(false), buildFoodTruckChrome(false), buildFoodTruckGlass(), buildFoodTruckLamps(false)] as const;
  owned.push(...truckGeos);
  const shadowGeo = new THREE.CircleGeometry(0.55, 20);
  owned.push(shadowGeo);
  const shadowMat = new THREE.MeshBasicMaterial({ color: SHADOW_COLOR, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false });
  const sceneryCache = new Map<string, { matte: THREE.BufferGeometry; lamp: THREE.BufferGeometry }>();

  return {
    async render(spec, chefs) {
      const level = getLevel(spec.levelId);
      const env = getLevelEnv(spec.levelId);
      const theme = levelTheme(env);
      const lay = envLayout(level);

      let scenery = sceneryCache.get(env.id);
      if (!scenery) {
        scenery = buildScenery(env.scenery, level, theme, seedFromText(env.id));
        sceneryCache.set(env.id, scenery);
      }

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(env.sky);
      scene.fog = new THREE.Fog(env.sky, env.fogNear + 4, env.fogFar + 10);
      const l = env.light;
      scene.add(new THREE.HemisphereLight(l.hemiSky, l.hemiGround, l.hemiIntensity));
      const sun = new THREE.DirectionalLight(l.sun, l.sunIntensity);
      sun.position.set(lay.cx + l.sunOffset[0], l.sunOffset[1], TRUCK_Z + l.sunOffset[2]);
      scene.add(sun);

      // Ground: pavement under the truck and a road strip in front, two flat planes.
      const pavement = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshStandardMaterial({ color: env.sidewalk, roughness: 1 }));
      pavement.rotation.x = -Math.PI / 2;
      pavement.position.set(lay.cx, 0, -6);
      const road = new THREE.Mesh(new THREE.PlaneGeometry(80, 12), new THREE.MeshStandardMaterial({ color: env.street, roughness: 1 }));
      road.rotation.x = -Math.PI / 2;
      road.position.set(lay.cx, 0.01, 8.2);
      scene.add(pavement, road);

      scene.add(new THREE.Mesh(scenery.matte, matteMat), new THREE.Mesh(scenery.lamp, lampMat));

      const mats = truckMaterials();
      const truck = new THREE.Group();
      truck.add(new THREE.Mesh(truckGeos[0], mats.body), new THREE.Mesh(truckGeos[1], mats.chrome), new THREE.Mesh(truckGeos[3], lampMat));
      const glass = new THREE.Mesh(truckGeos[2], mats.glass);
      glass.renderOrder = 2;
      truck.add(glass);
      truck.position.set(lay.cx, 0, TRUCK_Z);
      truck.rotation.y = TRUCK_YAW;
      scene.add(truck);

      const poses = choosePoses(spec.seed, spec.retake, chefs.length);
      const meshes = chefs.map((c) => new THREE.Mesh(chefGeometry(c.jacket, c.skin, c.hat), matteMat));
      // Size each chef from its own geometry (hats, horns and sombreros differ), then let the
      // framing helper keep every body inside the picture.
      const spots = placeChefs(lay.cx, width / height, poses, meshes.map((m) => extentOf(m.geometry)));
      meshes.forEach((g, i) => {
        const p = poses[i];
        const spot = spots[i];
        if (!p || !spot) return;
        g.position.set(spot.x, p.hop, spot.z);
        g.scale.setScalar(spot.scale);
        // Rotation order Y then Z keeps the lean about the chef's own forward axis.
        g.rotation.set(0, p.yaw, p.lean, 'YXZ');
        const s = new THREE.Mesh(shadowGeo, shadowMat);
        s.rotation.x = -Math.PI / 2;
        s.position.set(spot.x, 0.03, spot.z);
        s.scale.setScalar(spot.scale * (1 - p.hop * 1.5));
        scene.add(g, s);
      });

      const cam = postcardCamera(lay.cx, width / height);

      renderer.render(scene, cam);
      const drawCalls = renderer.info.render.calls;

      await ensureFont();
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('2D canvas unavailable');
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(gl, 0, 0);
      paintPostcard(ctx, spec.frame, spec.levelId, spec.stars);
      const blob = await toPng(out);

      // Per-render objects only; shared geometry, materials and the cached scenery stay.
      pavement.geometry.dispose();
      (pavement.material as THREE.Material).dispose();
      road.geometry.dispose();
      (road.material as THREE.Material).dispose();
      return { blob, drawCalls };
    },
    dispose() {
      owned.forEach((g) => g.dispose());
      sceneryCache.forEach((s) => {
        s.matte.dispose();
        s.lamp.dispose();
      });
      sceneryCache.clear();
      shadowMat.dispose();
      renderer.dispose();
      // Give the GL context back now: iOS Safari keeps only a handful alive.
      renderer.forceContextLoss();
    },
  };
}
