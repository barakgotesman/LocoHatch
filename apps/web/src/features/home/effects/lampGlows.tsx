import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildGlowTexture } from '../../../rendering/glow';
import { GROUND_Y, depthK } from '../backdropGeo';

/** The promenade lamps (x in apparent units, matching the lamp placement in backdropGeo). */
const LAMP_X = [-8.5, -5.4, 5.4, 8.5] as const;
const LAMP_Z = -1.7;
/** Each bulb hangs this far to the side of its pole and this high; the lamps face the truck. */
const BULB_SIDE = 0.45;
const BULB_HEIGHT = 2.78;
/** The halo round the bulb and the pool of light on the paving: size (world units), colour and opacity. */
const POOL_SIZE = 3.4;
const HALO_SIZE = 0.6;
const LAMP_LIGHT = '#FFB45E';
const POOL_OPACITY = 0.22;
const HALO_OPACITY = 0.45;

/**
 * The lamps are on: a soft halo round each bulb and a warm pool of light on the paving below it.
 * Four additive sprites and four flat discs; it is what makes the promenade read as evening.
 * Display only.
 */
export function LampGlows() {
  const tex = useMemo(buildGlowTexture, []);
  const halo = useMemo(() => new THREE.SpriteMaterial({ map: tex, color: LAMP_LIGHT, transparent: true, opacity: HALO_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending }), [tex]);
  const pool = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, color: LAMP_LIGHT, transparent: true, opacity: POOL_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [tex]);
  const disc = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(
    () => () => {
      tex.dispose();
      halo.dispose();
      pool.dispose();
      disc.dispose();
    },
    [tex, halo, pool, disc],
  );
  const k = depthK(LAMP_Z);
  return (
    <>
      {LAMP_X.map((x) => {
        // The lamps right of the truck are turned round, so their bulbs hang toward the truck.
        const bx = (x + (x > 0 ? -BULB_SIDE : BULB_SIDE)) * k;
        return (
          <group key={x}>
            <sprite material={halo} position={[bx, GROUND_Y + BULB_HEIGHT * k, LAMP_Z]} scale={[HALO_SIZE * k, HALO_SIZE * k, 1]} raycast={() => null} />
            <mesh geometry={disc} material={pool} position={[bx, GROUND_Y + 0.07, LAMP_Z + 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[POOL_SIZE * k, POOL_SIZE * k * 0.7, 1]} raycast={() => null} renderOrder={1} />
          </group>
        );
      })}
    </>
  );
}
