import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GROUND_Y, depthK } from './backdropGeo';
import { routeX } from './HomeEffects';
import type { Flight } from './HomeEffects';
import { BIKE_WHEEL, SCOOTER_WHEEL, cyclistGeo, scooterGeo, walkerGeo, wheelGeo } from './peopleModels';

/** What a mover is. */
type Kind = 'walk' | 'bike' | 'scooter';

/** One person on the move: what they are, which look, where their route runs, and the ground height under it. */
interface Mover extends Flight {
  kind: Kind;
  look: number;
  ground: number;
}

/** Ground heights: the raised green bike lane, and the sand behind the promenade. */
const LANE_Y = GROUND_Y + 0.04;
const SAND_Y = GROUND_Y - 0.14;
/** Model scale: people are about 0.56 tall, so this makes them roughly 1.7 world units beside the truck. */
const PERSON = 3;
/** Step rate of a walker (radians per second of the bob), and how far they bob and rock. */
const STEP_RATE = 9;
const STEP_BOB = 0.018;
const STEP_ROCK = 0.06;

/**
 * Everybody who moves: strollers on the boardwalk and the beach, cyclists and e-scooter riders on
 * the green lane in front of the truck. Speeds are in apparent units per second; flights loop with
 * a pause so the street is never empty for long nor crowded.
 */
const MOVERS: readonly Mover[] = [
  // The back of the boardwalk, well behind the truck's rear wall so nobody clips it.
  { kind: 'walk', look: 0, y: 0, z: -2.5, ground: SAND_Y, size: PERSON, speed: 0.55, dir: 1, gap: 2, start: 0.05 },
  { kind: 'walk', look: 3, y: 0, z: -2.65, ground: SAND_Y, size: PERSON, speed: 0.45, dir: -1, gap: 3, start: 0.4 },
  { kind: 'walk', look: 5, y: 0, z: -2.4, ground: SAND_Y, size: PERSON, speed: 0.62, dir: 1, gap: 4, start: 0.7 },
  // The beach: couples strolling along the sand and the water's edge.
  { kind: 'walk', look: 1, y: 0, z: -4.4, ground: SAND_Y, size: PERSON, speed: 0.38, dir: -1, gap: 3, start: 0.2 },
  { kind: 'walk', look: 4, y: 0, z: -4.5, ground: SAND_Y, size: PERSON, speed: 0.38, dir: -1, gap: 3, start: 0.17 },
  { kind: 'walk', look: 2, y: 0, z: -8.0, ground: SAND_Y, size: PERSON, speed: 0.3, dir: 1, gap: 2, start: 0.6 },
  // The outer edge of the green lane, clear of the truck's wheels and awning: two bikes and two e-scooters, passing each other.
  { kind: 'bike', look: 2, y: 0, z: 1.7, ground: LANE_Y, size: PERSON, speed: 1.9, dir: 1, gap: 5, start: 0.3 },
  { kind: 'bike', look: 5, y: 0, z: 1.85, ground: LANE_Y, size: PERSON, speed: 1.5, dir: -1, gap: 9, start: 0.75 },
  { kind: 'scooter', look: 3, y: 0, z: 1.78, ground: LANE_Y, size: PERSON, speed: 2.6, dir: -1, gap: 8, start: 0.1 },
  { kind: 'scooter', look: 0, y: 0, z: 1.62, ground: LANE_Y, size: PERSON, speed: 2.2, dir: 1, gap: 12, start: 0.55 },
];

/**
 * The street life of the title screen: every mover from the list above. Display only.
 * @param props.count - scale of how many appear (1 = all; weak phones show fewer)
 */
export function StreetLife({ count }: { count: number }) {
  const movers = MOVERS.filter((_, i) => i < Math.max(4, Math.round(MOVERS.length * count)) || i % 3 === 0);
  const parts = useMemo(
    () => ({
      bodies: movers.map((m) => (m.kind === 'walk' ? walkerGeo(m.look) : m.kind === 'bike' ? cyclistGeo(m.look) : scooterGeo(m.look))),
      bikeWheel: wheelGeo(BIKE_WHEEL),
      scooterWheel: wheelGeo(SCOOTER_WHEEL),
      mat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    }),
    // The mover list is a module constant, so it only changes with `count`.
    [count],
  );
  useEffect(
    () => () => {
      parts.bodies.forEach((g) => g.dispose());
      parts.bikeWheel.dispose();
      parts.scooterWheel.dispose();
      parts.mat.dispose();
    },
    [parts],
  );
  return (
    <>
      {movers.map((m, i) => (
        <Person key={i} mover={m} body={parts.bodies[i]!} wheel={m.kind === 'bike' ? parts.bikeWheel : parts.scooterWheel} mat={parts.mat} />
      ))}
    </>
  );
}

/**
 * One mover on its route.
 * @param props.mover - route and kind
 * @param props.body - the person (and bike or scooter) geometry
 * @param props.wheel - wheel geometry for riders
 * @param props.mat - shared material
 */
function Person({ mover, body, wheel, mat }: { mover: Mover; body: THREE.BufferGeometry; wheel: THREE.BufferGeometry; mat: THREE.Material }) {
  const group = useRef<THREE.Group>(null);
  const bob = useRef<THREE.Group>(null);
  const front = useRef<THREE.Mesh>(null);
  const rear = useRef<THREE.Mesh>(null);
  const radius = mover.kind === 'bike' ? BIKE_WHEEL : SCOOTER_WHEEL;
  const axle = mover.kind === 'bike' ? 0.22 : 0.2;
  useFrame(({ clock, camera, size }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const x = routeX(mover, t, camera, size);
    g.visible = x !== null;
    if (x === null) return;
    const k = depthK(mover.z);
    const s = mover.size * k;
    g.position.set(x * k, mover.ground, mover.z);
    g.scale.set(mover.dir * s, s, s);
    if (mover.kind === 'walk') {
      // A walking bob and rock, each person on their own beat.
      const beat = t * STEP_RATE * (0.8 + mover.speed * 0.5) + mover.look * 1.3;
      if (bob.current) {
        bob.current.position.y = Math.abs(Math.sin(beat)) * STEP_BOB;
        bob.current.rotation.z = Math.sin(beat) * STEP_ROCK;
      }
    } else {
      // The wheels roll by the distance covered, so they turn faster the faster the rider goes.
      const roll = (-mover.dir * x) / (radius * mover.size);
      if (front.current) front.current.rotation.z = roll;
      if (rear.current) rear.current.rotation.z = roll;
      if (bob.current) bob.current.rotation.z = Math.sin(t * 6 + mover.look) * 0.015;
    }
  });
  return (
    <group ref={group} visible={false}>
      <group ref={bob}>
        <mesh geometry={body} material={mat} raycast={() => null} frustumCulled={false} />
      </group>
      {mover.kind !== 'walk' && (
        <>
          <mesh ref={front} geometry={wheel} material={mat} position={[axle, radius, 0]} raycast={() => null} frustumCulled={false} />
          <mesh ref={rear} geometry={wheel} material={mat} position={[-axle, radius, 0]} raycast={() => null} frustumCulled={false} />
        </>
      )}
    </group>
  );
}
