import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildGlowTexture } from '../../rendering/glow';
import { SKY_Z, buildBackdrop, buildSeaTexture, depthK } from './backdropGeo';
import { SunRays } from './HomeEffects';
import { buildSeaMaterial } from './seaMaterial';

/**
 * The title screen's 3D seafront: sky and sun, the drifting sea, the Jaffa and White City skylines
 * in layers, the beach and promenade. Four meshes and a glow sprite in all (see backdropGeo.ts).
 * It is not lit by the scene's lights except the solid mesh. It stays fully visible when the camera zooms in
 * on the chef, so the picker is shown against the same seafront as the menu.
 */

/** Clouds sway side to side: apparent half-distance and radians per second (a slow sine, so nothing ever wraps or pops). */
const CLOUD_SWING = 2.2;
const CLOUD_RATE = 0.07;
/** How much brighter than white the lit windows and lamps are drawn when bloom is on. */
const WINDOW_BOOST = 1.35;
/** Sun glow: colour, apparent size multiple of the sun's radius, and opacity. */
const SUN_GLOW_COLOR = '#FFB347';
const SUN_GLOW_SCALE = 3.0;
const SUN_GLOW_OPACITY = 0.4;
/** The pink sun path on the water: colour and opacity. */
const PATH_COLOR = '#FF9F7A';
const PATH_OPACITY = 0.5;
/**
 * @param props.reduced - no waves and no cloud drift
 * @param props.sunOut - filled with the sun's world position, for effects that follow it
 * @param props.glow - brightness multiplier for the sun and its rays (above 1 they bloom; 1 on weak phones)
 */
export function HomeBackdrop({ reduced, glow = 1, sunOut }: { reduced: boolean; glow?: number; sunOut?: THREE.Vector3 }) {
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
      // Lit windows and lamps: above white when bloom is on, so they glow.
      glow: flat(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1, 1, 1).multiplyScalar(glow > 1 ? WINDOW_BOOST : 1), toneMapped: false })),
      sky: flat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      clouds: flat(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
      sea: buildSeaMaterial(seaTex, glow > 1 ? 1 : 0.4),
      path: new THREE.MeshBasicMaterial({ color: PATH_COLOR, transparent: true, opacity: PATH_OPACITY, depthWrite: false, toneMapped: false }),
      sun: new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(SUN_GLOW_COLOR).multiplyScalar(glow), transparent: true, opacity: SUN_GLOW_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending }),
    };
  }, [seaTex, glowTex, glow]);
  const clouds = useRef<THREE.Mesh>(null);
  // Tell effects where the sun is (the dusk grade spreads its light from there).
  useEffect(() => {
    sunOut?.copy(geos.sunAt);
  }, [sunOut, geos]);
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
    mats.sea.uniforms.time!.value = t;
    if (clouds.current) clouds.current.position.x = Math.sin(t * CLOUD_RATE) * CLOUD_SWING * depthK(SKY_Z);
  });
  const sun = geos.sunAt;
  return (
    <group>
      <mesh geometry={geos.sky} material={mats.sky} raycast={() => null} frustumCulled={false} renderOrder={-3} />
      <sprite material={mats.sun} position={[sun.x, sun.y, sun.z + 8]} scale={[geos.sunRadius * SUN_GLOW_SCALE, geos.sunRadius * SUN_GLOW_SCALE, 1]} renderOrder={-2} raycast={() => null} />
      {glow > 1 && <SunRays sun={sun} radius={geos.sunRadius} boost={glow} reduced={reduced} />}
      <mesh ref={clouds} geometry={geos.clouds} material={mats.clouds} raycast={() => null} frustumCulled={false} renderOrder={-2} />
      <mesh geometry={geos.sea} material={mats.sea} raycast={() => null} frustumCulled={false} renderOrder={-1} />
      <mesh geometry={geos.path} material={mats.path} raycast={() => null} frustumCulled={false} renderOrder={0} />
      <mesh geometry={geos.solid} material={mats.solid} raycast={() => null} frustumCulled={false} />
      <mesh geometry={geos.glow} material={mats.glow} raycast={() => null} frustumCulled={false} />
    </group>
  );
}

