import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { buildSoftGlowTexture } from '../glow';
import { lampMat } from '../materials';
import { buildFoodTruckBody, buildFoodTruckChrome, buildFoodTruckGlass, buildFoodTruckLamps, buildFoodTruckWheel, buildFoodTruckWheelSpokes, truckMaterials, WHEEL_DEFAULT_SPIN, WHEEL_ROLL_RADIUS, WHEEL_SIDES, WHEEL_X, WHEEL_Y, WHEEL_ZS, EXHAUST_POS } from './foodTruckGeo';

/** Glow and light tunables, in truck units (the model is ~3 long). */
const GLOW = {
  // Soft and warm, like real lamps seen through a little haze: small, low-strength glows over a smooth falloff.
  headlight: { color: '#FFE6B0', scale: 0.62, opacity: 0.42 },
  tail: { color: '#F2493A', scale: 0.4, opacity: 0.34 },
  interior: { color: '#FFD08A', scale: 1.7, opacity: 0.16 },
  beacon: { color: '#F5A940', scale: 0.42, lowOpacity: 0.1, highOpacity: 0.5, blinkHz: 0.9 },
  /** Ground light pool in front of the truck while it drives. */
  pool: { color: '#FFE0A0', opacity: 0.26, length: 4.2, width: 2.2, ahead: 3.4, easeRate: 6 },
  /** Exhaust trail: how many puffs, how long one lives, how high it climbs and how big it gets. Each stays where it was left, so a moving truck leaves a trail. */
  puff: { count: 10, life: 1.3, rise: 0.45, grow: 0.34, start: 0.1, color: '#DAD5CC', opacity: 0.3 },
} as const;
/** Reused every frame when the wheels turn, so no allocation happens per frame. */
const WHEEL_EULER = new THREE.Euler();
const WHEEL_QUAT = new THREE.Quaternion();
const WHEEL_POS = new THREE.Vector3();
const WHEEL_ONE = new THREE.Vector3(1, 1, 1);
const WHEEL_MATRIX = new THREE.Matrix4();

/** What the component needs to move things that depend on driving. */
export interface TruckDrive {
  /** True while the truck is moving (map); read every frame without re-rendering. */
  current: boolean;
  /**
   * Distance the truck has rolled so far, in truck units, if the host knows it. The wheels turn
   * by exactly that distance, so they slow down as the truck brakes. Without it, the wheels spin
   * at a steady rate while `current` is true.
   */
  roll?: number;
}

/**
 * The food truck with its glow and light effects: the four geometries, additive glow sprites on
 * the headlights, tail lamps, interior and beacon, and while `drive.current` is true a pool of
 * light on the ground ahead plus a few exhaust puffs. The blinking beacon and the puffs are off
 * under reduced motion. No real lights are added. Children are placed in the truck's own
 * coordinates (the title screen puts the chef inside).
 * @param props.lite - low-detail geometry and fewer sprites (the map)
 * @param props.drive - driving flag; omit for a parked truck
 * @param props.reduced - no blinking, no puffs
 * @param props.children - things inside or on the truck
 */
export function FoodTruck({ lite = false, drive, reduced, children }: { lite?: boolean; drive?: TruckDrive; reduced: boolean; children?: ReactNode }) {
  const mats = truckMaterials();
  const geos = useMemo(
    () => ({
      body: buildFoodTruckBody(lite, false),
      chrome: buildFoodTruckChrome(lite, false),
      glass: buildFoodTruckGlass(),
      lamps: buildFoodTruckLamps(lite),
      wheel: buildFoodTruckWheel(lite),
      spokes: lite ? null : buildFoodTruckWheelSpokes(),
    }),
    [lite],
  );
  // The wheels are two instanced meshes (paint and chrome) of four wheels each, turned by rewriting the instance matrices.
  const wheelPaint = useRef<THREE.InstancedMesh>(null);
  const wheelChrome = useRef<THREE.InstancedMesh>(null);
  const wheelAngle = useRef({ now: 0, written: Number.NaN });
  const glowTex = useMemo(buildSoftGlowTexture, []);
  const glow = useMemo(() => {
    const make = (color: string, opacity: number): THREE.SpriteMaterial => new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    return {
      head: make(GLOW.headlight.color, GLOW.headlight.opacity),
      tail: make(GLOW.tail.color, GLOW.tail.opacity),
      interior: make(GLOW.interior.color, GLOW.interior.opacity),
      beacon: make(GLOW.beacon.color, reduced ? GLOW.beacon.highOpacity * 0.6 : GLOW.beacon.lowOpacity),
      pool: new THREE.MeshBasicMaterial({ map: glowTex, color: GLOW.pool.color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      puffs: Array.from({ length: GLOW.puff.count }, () => new THREE.SpriteMaterial({ map: glowTex, color: GLOW.puff.color, transparent: true, opacity: 0, depthWrite: false })),
    };
  }, [glowTex, reduced]);
  const pool = useRef<THREE.Mesh>(null);
  const puffs = useRef<(THREE.Sprite | null)[]>([]);
  // Per puff: when it was born (-1 when free) and how far the truck had rolled then; plus the rate limit and the map's stand-in distance.
  const puffState = useRef(Array.from({ length: GLOW.puff.count }, () => ({ born: -1, roll0: 0 })));
  const trail = useRef({ lastSpawn: -10, virtualRoll: 0 });
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g?.dispose());
      [glow.head, glow.tail, glow.interior, glow.beacon, glow.pool, ...glow.puffs].forEach((m) => m.dispose());
      glowTex.dispose();
    },
    [geos, glow, glowTex],
  );

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const driving = !!drive?.current;
    // Wheels: by the distance rolled when the host reports it, else at a steady rate while driving.
    const w = wheelAngle.current;
    if (!reduced) {
      if (drive?.roll !== undefined) w.now = drive.roll / WHEEL_ROLL_RADIUS;
      else if (driving) w.now += WHEEL_DEFAULT_SPIN * Math.min(delta, 0.05);
    }
    if (w.now !== w.written) {
      w.written = w.now;
      for (const mesh of [wheelPaint.current, wheelChrome.current]) {
        if (!mesh) continue;
        let i = 0;
        for (const side of WHEEL_SIDES) {
          for (const z of WHEEL_ZS) {
            // Rolling forward (+z) is a positive turn about the x axis; both sides turn the same way.
            WHEEL_EULER.set(w.now, 0, 0);
            WHEEL_MATRIX.compose(WHEEL_POS.set(side * WHEEL_X, WHEEL_Y, z), WHEEL_QUAT.setFromEuler(WHEEL_EULER), WHEEL_ONE);
            mesh.setMatrixAt(i, WHEEL_MATRIX);
            i += 1;
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    // A smooth pulse, not an on/off step: a hard strobe on a small bright sprite reads as flicker.
    if (!reduced) glow.beacon.opacity = GLOW.beacon.lowOpacity + (GLOW.beacon.highOpacity - GLOW.beacon.lowOpacity) * (0.5 + 0.5 * Math.sin(t * GLOW.beacon.blinkHz * Math.PI * 2));
    const goal = driving ? GLOW.pool.opacity : 0;
    glow.pool.opacity = reduced ? goal : THREE.MathUtils.damp(glow.pool.opacity, goal, GLOW.pool.easeRate, Math.min(delta, 0.05));
    if (pool.current) pool.current.visible = glow.pool.opacity > 0.01;
    // Smoke trail. A puff is born at the exhaust and then stays where it is in the world, so as the
    // truck rolls on (forward is +z in its own frame) the puff slides back along -z. The distance is
    // the host's `roll`, or a stand-in that grows at the wheels' steady rate (the map). Puffs finish
    // their fade after the truck stops, so the trail thins out instead of vanishing.
    const tr = trail.current;
    if (drive?.roll === undefined && driving && !reduced) tr.virtualRoll += WHEEL_DEFAULT_SPIN * WHEEL_ROLL_RADIUS * Math.min(delta, 0.05);
    const rolled = drive?.roll ?? tr.virtualRoll;
    const emit = driving && !reduced;
    glow.puffs.forEach((m, i) => {
      const s = puffs.current[i];
      const st = puffState.current[i];
      if (!s || !st) return;
      if (st.born < 0) {
        if (!emit || t - tr.lastSpawn < GLOW.puff.life / GLOW.puff.count) {
          m.opacity = 0;
          return;
        }
        st.born = t;
        st.roll0 = rolled;
        tr.lastSpawn = t;
      }
      const age = (t - st.born) / GLOW.puff.life;
      if (age >= 1) {
        st.born = -1;
        m.opacity = 0;
        return;
      }
      s.position.set(EXHAUST_POS[0], EXHAUST_POS[1] + age * GLOW.puff.rise, EXHAUST_POS[2] - (rolled - st.roll0));
      const size = GLOW.puff.start + age * GLOW.puff.grow;
      s.scale.set(size, size, 1);
      // Fades in over the first moments (no pop), then thins out.
      m.opacity = GLOW.puff.opacity * (1 - age) * Math.min(1, age * 8);
    });
  });

  return (
    <group>
      <mesh geometry={geos.body} material={mats.body} raycast={() => null} />
      <mesh geometry={geos.chrome} material={mats.chrome} raycast={() => null} />
      <mesh geometry={geos.lamps} material={lampMat} raycast={() => null} />
      <instancedMesh ref={wheelPaint} args={[geos.wheel, mats.body, 4]} frustumCulled={false} raycast={() => null} />
      {geos.spokes && <instancedMesh ref={wheelChrome} args={[geos.spokes, mats.chrome, 4]} frustumCulled={false} raycast={() => null} />}
      <mesh geometry={geos.glass} material={mats.glass} renderOrder={2} raycast={() => null} />
      {[-0.5, 0.5].map((x) => (
        <sprite key={`h${x}`} material={glow.head} position={[x, 0.72, 1.62]} scale={[GLOW.headlight.scale, GLOW.headlight.scale, 1]} raycast={() => null} />
      ))}
      {[-0.66, 0.66].map((x) => (
        <sprite key={`t${x}`} material={glow.tail} position={[x, 0.9, -1.7]} scale={[GLOW.tail.scale, GLOW.tail.scale, 1]} raycast={() => null} />
      ))}
      <sprite material={glow.beacon} position={[-0.6, 2.0, 0.3]} scale={[GLOW.beacon.scale, GLOW.beacon.scale, 1]} raycast={() => null} />
      {!lite && <sprite material={glow.interior} position={[0, 1.4, -0.6]} scale={[GLOW.interior.scale, GLOW.interior.scale, 1]} raycast={() => null} />}
      {/* Light pool on the ground ahead: a flat glow stretched along the direction of travel. */}
      <mesh ref={pool} material={glow.pool} position={[0, 0.04, GLOW.pool.ahead]} rotation={[-Math.PI / 2, 0, 0]} scale={[GLOW.pool.width, GLOW.pool.length, 1]} visible={false} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {glow.puffs.map((m, i) => (
        <sprite
          key={i}
          ref={(s) => {
            puffs.current[i] = s;
          }}
          material={m}
          position={EXHAUST_POS}
          raycast={() => null}
        />
      ))}
      {children}
    </group>
  );
}
