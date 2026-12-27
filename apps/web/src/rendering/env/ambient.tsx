import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { LevelEnvDef, SceneryKind } from '@loco/shared';
import { matteMat } from '../materials';
import { decoRandom } from '../models/build';
import { usePrefersReducedMotion } from '../motion';
import { QUALITY, deviceQuality } from '../quality';
import type { EnvLayout } from './layout';
import { birdGeometry, bikeGeometry, carGeometry, dogGeometry, walkerGeometry } from './people';
import type { Accessory, WalkerLook } from './people';

/**
 * Ambient street life: passers-by (and a dog on a lead), cars and cyclists, and birds. All of it
 * is decoration drawn from a seeded sequence. None of it is in the game state, none of it takes
 * taps, and none of it enters the truck or the customer queue: pedestrians keep to two lanes
 * behind the queue, traffic to the lanes beside the truck. Everything moves in one useFrame with
 * pre-allocated temporaries; under reduced motion people and vehicles stand still and birds
 * stay put.
 */

const COATS = ['#8E7DBE', '#E07A5F', '#81B29A', '#F2CC8F', '#6D9DC5', '#E8432E', '#2547C9', '#F4F1E8', '#1FA79B', '#C98BFF'];
const NIGHT_COATS = ['#FF8FC2', '#7FD0FF', '#FFD23F', '#C98BFF', '#9DFF6B', '#F4F1E8'];
const HAIR = ['#3B2A20', '#C98B4E', '#1E1E24', '#8A4B2A', '#E8C27A', '#A33B2B'];
const PAINT = ['#E8432E', '#F4F1E8', '#2547C9', '#F4A81D', '#2BA84A', '#7B4FD6', '#1FA79B'];
const BROLLY = ['#E8432E', '#F4A81D', '#2BA84A', '#7B4FD6', '#1FA79B', '#FF4F81'];

/** What people carry in each kind of street. */
const ACCESSORIES: Record<SceneryKind, Accessory[]> = {
  officePark: ['phone', 'bag', 'none', 'phone', 'cap'],
  boulevard: ['hat', 'bag', 'none', 'cap', 'hat'],
  cityStreet: ['umbrella', 'umbrella', 'umbrella', 'bag', 'umbrella'],
  nightMarket: ['cap', 'phone', 'none', 'hat', 'bag'],
};

/** Longest walk before a pedestrian or vehicle wraps back to the start. */
const WALK_SPAN = 28;

const dummy = new THREE.Object3D();

/** One pedestrian's fixed attributes. */
interface Walker {
  look: WalkerLook;
  lane: 0 | 1;
  dir: 1 | -1;
  speed: number;
  start: number;
  phase: number;
  dog: boolean;
}

/** One vehicle's fixed attributes. */
interface Vehicle {
  bike: boolean;
  paint: string;
  x: number;
  dir: 1 | -1;
  speed: number;
  start: number;
}

/**
 * Wrap a travelled distance into [0, span).
 * @param d - distance
 * @param span - loop length
 * @returns wrapped value
 */
function wrap(d: number, span: number): number {
  return ((d % span) + span) % span;
}

/**
 * Pedestrians: each is one mesh, a dog is one more. Pose is a walking bob and a gentle sway.
 * @param props.env - environment data
 * @param props.lay - street layout
 * @param props.seed - decoration seed
 */
function Walkers({ env, lay, seed }: { env: LevelEnvDef; lay: EnvLayout; seed: number }) {
  const reduced = usePrefersReducedMotion();
  const n = Math.round(env.ambient.walkers * QUALITY[deviceQuality()].ambient);
  const walkers = useMemo<Walker[]>(() => {
    const rnd = decoRandom(seed + 7);
    const coats = env.scenery === 'nightMarket' ? NIGHT_COATS : COATS;
    const acc = ACCESSORIES[env.scenery];
    const rain = env.scenery === 'cityStreet';
    return Array.from({ length: n }, (_, i) => ({
      look: {
        coat: coats[Math.floor(rnd() * coats.length)]!,
        hair: HAIR[Math.floor(rnd() * HAIR.length)]!,
        skin: Math.floor(rnd() * 4),
        accessory: acc[i % acc.length]!,
        brolly: BROLLY[Math.floor(rnd() * BROLLY.length)]!,
      },
      lane: (i % 2) as 0 | 1,
      dir: i % 2 === 0 ? 1 : -1,
      speed: (rain ? 0.7 : 0.45) + rnd() * 0.25,
      start: rnd() * WALK_SPAN,
      phase: rnd() * Math.PI * 2,
      dog: env.ambient.dog && i === 0,
    }));
  }, [env, n, seed]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const dogMesh = useRef<THREE.Mesh>(null);
  const x0 = lay.cx - WALK_SPAN / 2;

  /**
   * Pose everyone for time t.
   * @param t - seconds
   */
  const pose = (t: number) => {
    walkers.forEach((w, i) => {
      const m = meshes.current[i];
      if (!m) return;
      const x = x0 + wrap(w.start + w.dir * w.speed * t, WALK_SPAN);
      const step = t * w.speed * 7 + w.phase;
      m.position.set(x, Math.abs(Math.sin(step)) * 0.05, lay.walkZ[w.lane]);
      m.rotation.set(0, w.dir > 0 ? Math.PI / 2 : -Math.PI / 2, Math.sin(step) * 0.05);
      if (w.dog && dogMesh.current) {
        const d = dogMesh.current;
        d.position.set(x - w.dir * 0.95, Math.abs(Math.sin(step * 1.6)) * 0.03, lay.walkZ[w.lane] + 0.12);
        d.rotation.set(0, m.rotation.y, 0);
      }
    });
  };

  useLayoutEffect(() => {
    // Standing pose for reduced motion, and the first frame for everyone.
    pose(reduced ? 4 : 0);
  }, [walkers, reduced]);
  useFrame(({ clock }) => {
    if (!reduced) pose(clock.elapsedTime);
  });

  return (
    <>
      {walkers.map((w, i) => (
        <mesh key={i} ref={(el) => {
            meshes.current[i] = el;
          }} geometry={walkerGeometry(w.look)} material={matteMat} scale={0.88} raycast={() => null} />
      ))}
      {walkers.some((w) => w.dog) && <mesh ref={dogMesh} geometry={dogGeometry()} material={matteMat} raycast={() => null} />}
    </>
  );
}

/**
 * Cars and cyclists driving down the lanes beside the truck, in both directions.
 * @param props.env - environment data
 * @param props.lay - street layout
 * @param props.rows - truck rows, to size the loop
 * @param props.seed - decoration seed
 */
function Traffic({ env, lay, rows, seed }: { env: LevelEnvDef; lay: EnvLayout; rows: number; seed: number }) {
  const reduced = usePrefersReducedMotion();
  const n = Math.round(env.ambient.vehicles * QUALITY[deviceQuality()].ambient);
  const loop = rows + 26;
  const vehicles = useMemo<Vehicle[]>(() => {
    const rnd = decoRandom(seed + 13);
    return Array.from({ length: n }, (_, i) => {
      const bike = env.scenery === 'nightMarket' || (env.scenery === 'boulevard' && i % 2 === 0);
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const x = bike ? (dir > 0 ? lay.bayL : lay.bayR) : dir > 0 ? lay.laneL : lay.laneR;
      return { bike, paint: PAINT[Math.floor(rnd() * PAINT.length)]!, x, dir, speed: (bike ? 1.3 : 2.4) + rnd() * 0.5, start: rnd() * loop };
    });
  }, [env, n, lay, loop, seed]);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const pose = (t: number) => {
    vehicles.forEach((v, i) => {
      const m = meshes.current[i];
      if (!m) return;
      const d = wrap(v.start + v.speed * t, loop);
      // Forward is +z for dir 1; the model is turned round for the other lane.
      m.position.set(v.x, -0.45 + (v.bike ? 0 : 0), v.dir > 0 ? -12 + d : rows + 14 - d);
      m.rotation.y = v.dir > 0 ? 0 : Math.PI;
    });
  };
  useLayoutEffect(() => {
    pose(reduced ? 6 : 0);
  }, [vehicles, reduced]);
  useFrame(({ clock }) => {
    if (!reduced) pose(clock.elapsedTime);
  });
  return (
    <>
      {vehicles.map((v, i) => (
        <mesh key={i} ref={(el) => {
            meshes.current[i] = el;
          }} geometry={v.bike ? bikeGeometry(v.paint) : carGeometry(v.paint)} material={matteMat} castShadow={false} raycast={() => null} />
      ))}
    </>
  );
}

/**
 * A few birds on the pavement that hop and peck, one instanced mesh.
 * @param props.env - environment data
 * @param props.lay - street layout
 * @param props.seed - decoration seed
 */
function Birds({ env, lay, seed }: { env: LevelEnvDef; lay: EnvLayout; seed: number }) {
  const reduced = usePrefersReducedMotion();
  const n = Math.round(env.ambient.birds * QUALITY[deviceQuality()].ambient);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const rnd = decoRandom(seed + 29);
    return Array.from({ length: n }, () => {
      // Keep out of the queue lane in front of the hatch.
      const side = rnd() > 0.5 ? 1 : -1;
      const gap = (lay.hatchMax - lay.hatchMin) / 2 + 1.6 + rnd() * 3.5;
      return { x: lay.cx + side * gap, z: -1.7 - rnd() * 1.4, ph: rnd() * Math.PI * 2, rot: rnd() * Math.PI * 2 };
    });
  }, [n, lay, seed]);
  const pose = (t: number) => {
    const m = mesh.current;
    if (!m) return;
    spots.forEach((s, i) => {
      // A quick hop now and then, and a peck in between; still when motion is reduced.
      const hop = reduced ? 0 : Math.max(0, Math.sin(t * 1.7 + s.ph * 5)) ** 10 * 0.14;
      const peck = reduced ? 0 : Math.max(0, Math.sin(t * 4 + s.ph)) > 0.9 ? 0.5 : 0;
      dummy.position.set(s.x, hop, s.z);
      dummy.rotation.set(peck, s.rot, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => {
    pose(0);
  }, [spots, reduced]);
  useFrame(({ clock }) => {
    if (!reduced) pose(clock.elapsedTime);
  });
  if (n === 0) return null;
  return <instancedMesh key={n} ref={mesh} args={[birdGeometry(), matteMat, n]} frustumCulled={false} raycast={() => null} />;
}

/**
 * All the decorative life of a level.
 * @param props.env - environment data
 * @param props.lay - street layout
 * @param props.rows - truck rows
 * @param props.seed - decoration seed
 */
export function Ambient({ env, lay, rows, seed }: { env: LevelEnvDef; lay: EnvLayout; rows: number; seed: number }) {
  return (
    <group raycast={() => null}>
      <Walkers env={env} lay={lay} seed={seed} />
      <Traffic env={env} lay={lay} rows={rows} seed={seed} />
      <Birds env={env} lay={lay} seed={seed} />
    </group>
  );
}
