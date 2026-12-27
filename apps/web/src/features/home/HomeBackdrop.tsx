import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildGlowTexture } from '../../rendering/glow';
import { SKY_Z, buildBackdrop, buildSeaTexture, depthK } from './backdropGeo';

/**
 * The title screen's 3D seafront: sky and sun, the drifting sea, the Jaffa and White City skylines
 * in layers, the beach and promenade. Four meshes and a glow sprite in all (see backdropGeo.ts).
 * It is not lit by the scene's lights except the solid mesh, and it fades out as the camera zooms in
 * on the chef so the showroom backdrop behind the canvas takes over.
 */

/** Sea foam scrolls this many tiles per second. */
const SEA_SCROLL = 0.012;
/** Clouds sway side to side: apparent half-distance and radians per second (a slow sine, so nothing ever wraps or pops). */
const CLOUD_SWING = 2.2;
const CLOUD_RATE = 0.07;
/** Sun glow: colour, apparent size multiple of the sun's radius, and opacity. */
const SUN_GLOW_COLOR = '#FFB347';
const SUN_GLOW_SCALE = 3.0;
const SUN_GLOW_OPACITY = 0.4;
/** The pink sun path on the water: colour and opacity. */
const PATH_COLOR = '#FF9F7A';
const PATH_OPACITY = 0.5;
/**
 * @param props.reduced - no waves and no cloud drift
 * @param props.zoom - the camera rig's zoom progress 0..1; the backdrop fades out as it rises
 */
export function HomeBackdrop({ reduced, zoom }: { reduced: boolean; zoom: { current: number } }) {
  const geos = useMemo(buildBackdrop, []);
  const seaTex = useMemo(buildSeaTexture, []);
  const glowTex = useMemo(buildGlowTexture, []);
  const mats = useMemo(() => {
    const flat = (m: THREE.Material): THREE.Material => {
      m.transparent = false;
      return m;
    };
    return {
      // Lighting (haze, sun rim, lavender shade) is painted into the vertex colours, so no lights are needed.
      solid: flat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      glow: flat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      sky: flat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      clouds: flat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      sea: flat(new THREE.MeshBasicMaterial({ map: seaTex, toneMapped: false })),
      path: new THREE.MeshBasicMaterial({ color: PATH_COLOR, transparent: true, opacity: PATH_OPACITY, depthWrite: false, toneMapped: false }),
      sun: new THREE.SpriteMaterial({ map: glowTex, color: SUN_GLOW_COLOR, transparent: true, opacity: SUN_GLOW_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending }),
    };
  }, [seaTex, glowTex]);
  const clouds = useRef<THREE.Mesh>(null);
  const lastFade = useRef(-1);
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g instanceof THREE.BufferGeometry && g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      seaTex.dispose();
      glowTex.dispose();
    },
    [geos, mats, seaTex, glowTex],
  );
  useFrame(({ clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    seaTex.offset.x = (t * SEA_SCROLL) % 1;
    if (clouds.current) clouds.current.position.x = Math.sin(t * CLOUD_RATE) * CLOUD_SWING * depthK(SKY_Z);
    // Fade everything while zoomed in; only the materials that must blend are made transparent, and only while fading.
    const fade = 1 - zoom.current;
    if (fade === lastFade.current) return;
    lastFade.current = fade;
    const blend = fade < 0.999;
    for (const [key, m] of Object.entries(mats)) {
      if (key === 'sun' || key === 'path') {
        m.opacity = (key === 'sun' ? SUN_GLOW_OPACITY : PATH_OPACITY) * fade;
        continue;
      }
      m.transparent = blend;
      m.opacity = fade;
      m.needsUpdate = true;
    }
  });
  const sun = geos.sunAt;
  return (
    <group>
      <mesh geometry={geos.sky} material={mats.sky} raycast={() => null} frustumCulled={false} renderOrder={-3} />
      <sprite material={mats.sun} position={[sun.x, sun.y, sun.z + 8]} scale={[geos.sunRadius * SUN_GLOW_SCALE, geos.sunRadius * SUN_GLOW_SCALE, 1]} renderOrder={-2} raycast={() => null} />
      <mesh ref={clouds} geometry={geos.clouds} material={mats.clouds} raycast={() => null} frustumCulled={false} renderOrder={-2} />
      <mesh geometry={geos.sea} material={mats.sea} raycast={() => null} frustumCulled={false} renderOrder={-1} />
      <mesh geometry={geos.path} material={mats.path} raycast={() => null} frustumCulled={false} renderOrder={0} />
      <mesh geometry={geos.solid} material={mats.solid} raycast={() => null} frustumCulled={false} />
      <mesh geometry={geos.glow} material={mats.glow} raycast={() => null} frustumCulled={false} />
    </group>
  );
}

