import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { QUALITY, deviceQuality } from '../../rendering/quality';
import { usePrefersReducedMotion } from '../../rendering/motion';
import {
  armGeometry,
  boardGeometry,
  cyclistGeometry,
  dogGeometry,
  floaterGeometry,
  kayakGeometry,
  legGeometry,
  lifeMat,
  rippleGeometry,
  rowboatGeometry,
  scooterGeometry,
  swimmerGeometry,
  walkerGeometry,
  WALKER,
} from './lifeModels';
import {
  FURS,
  HULL_TINTS,
  SEA_TINTS,
  SHIRTS,
  STREET_LIFE,
  TROUSERS,
  buildLanes,
  lanePoint,
  layoutSea,
  layoutStreet,
  pace,
  seaObstacles,
  seaPose,
  stepCrosser,
  truckDistance,
} from './lifeLayout';
import type { CrossState, LanePoint, SeaEntity, StreetFolk } from './lifeLayout';
import { WATER_Y } from './mapLayout';
import type { MapSlot } from './mapLayout';
import type { Spot } from './props';

/**
 * The map's little people, drawn with a handful of InstancedMeshes (one per kind of thing) and
 * moved in one useFrame by writing instance matrices: no per-person components, no per-frame
 * allocation. Layout and timing come from mapLife.ts. Under reduced motion everyone is posed
 * once and stays still, with no ripples. Display only.
 */

// --- Tunables (presentation only) ---------------------------------------------------------
/** The frozen moment reduced motion poses everyone at (seconds into the loop). */
const REST_TIME = 3;
/** Arm stroke range (radians above horizontal) and the beat of the stroke. */
const STROKE_LOW = 0.15;
const STROKE_HIGH = 1.05;
const STROKE_RATE = 3.2;
/** Raised arm of someone waving, and how fast it waves. */
const WAVE_RAISE = 1.4;
const WAVE_SWEEP = 0.55;
const WAVE_RATE = 8;
/** Ripple: ring radius range, seconds per ring, and the color it fades to. */
const RIPPLE_MIN = 0.07;
const RIPPLE_GROW = 0.24;
const RIPPLE_PERIOD = 1.7;
const RIPPLE_FROM = '#FFFFFF';
const RIPPLE_TO = '#3FB1C2';
/** Leg swing (radians) and the walking stride in world units per step. */
const LEG_SWING = 0.6;
const STRIDE = 0.2;
/** Height of a ripple above the water so it never z-fights with the surface. */
const RIPPLE_LIFT = 0.014;

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpM = new THREE.Matrix4();
const tmpL = new THREE.Matrix4();
const tmpC = new THREE.Color();
const colA = new THREE.Color(RIPPLE_FROM);
const colB = new THREE.Color(RIPPLE_TO);

/**
 * Write a base transform: position, heading around y, a roll around the heading axis, and scale.
 * @param out - matrix to fill
 * @param x - x
 * @param y - y
 * @param z - z
 * @param heading - radians around y (0 faces +z)
 * @param roll - radians around the forward axis
 * @param scale - uniform scale
 */
function place(out: THREE.Matrix4, x: number, y: number, z: number, heading: number, roll: number, scale: number): void {
  tmpQ.setFromAxisAngle(Y_AXIS, heading);
  if (roll !== 0) tmpQ.multiply(tmpQ2.setFromEuler(tmpE.set(0, 0, roll)));
  out.compose(tmpV.set(x, y, z), tmpQ, tmpS.setScalar(scale));
}

/**
 * A part hung off a base transform (an arm at a shoulder, a leg at a hip).
 * @param out - matrix to fill
 * @param base - the person's matrix
 * @param x - local x
 * @param y - local y
 * @param z - local z
 * @param pitch - radians around local x
 * @param yaw - radians around local y, applied after the pitch
 */
function hang(out: THREE.Matrix4, base: THREE.Matrix4, x: number, y: number, z: number, pitch: number, yaw = 0): void {
  tmpQ.setFromEuler(tmpE.set(pitch, 0, 0));
  if (yaw !== 0) tmpQ.premultiply(tmpQ2.setFromAxisAngle(Y_AXIS, yaw));
  tmpL.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(1, 1, 1));
  out.multiplyMatrices(base, tmpL);
}

/** Where each person's matrices live in the instanced meshes. */
interface Slot {
  mesh: 0 | 1 | 2;
  index: number;
}

/**
 * Assign every pedestrian to the mesh of its accessory.
 * @param folks - everyone on the street
 * @returns one slot per walker (null for riders) and the count per mesh
 */
function sortWalkers(folks: readonly StreetFolk[]): { slots: (Slot | null)[]; counts: [number, number, number]; bikes: number[]; scooters: number[]; rider: number[] } {
  const counts: [number, number, number] = [0, 0, 0];
  const bikes: number[] = [];
  const scooters: number[] = [];
  const rider: number[] = [];
  const slots = folks.map((f, i) => {
    if (f.kind === 'cyclist') {
      rider[i] = bikes.length;
      bikes.push(i);
      return null;
    }
    if (f.kind === 'scooter') {
      rider[i] = scooters.length;
      scooters.push(i);
      return null;
    }
    const mesh = f.accessory === 'bag' ? 1 : f.accessory === 'umbrella' ? 2 : 0;
    return { mesh, index: counts[mesh]!++ } satisfies Slot;
  });
  return { slots, counts, bikes, scooters, rider };
}

/**
 * Swimmers, paddlers, boats, walkers, riders and dogs for the map.
 * @param props.slots - pads
 * @param props.curve - road curve
 * @param props.seaTaken - water footprints of landmarks to keep clear of
 * @param props.liveAt - the truck's current position in pad units (written by the truck every frame)
 */
export function PeopleLayer({
  slots,
  curve,
  seaTaken,
  liveAt,
}: {
  slots: readonly MapSlot[];
  curve: THREE.CatmullRomCurve3;
  seaTaken: readonly Spot[];
  liveAt: React.RefObject<number>;
}) {
  const reduced = usePrefersReducedMotion();
  // Weak phones and reduced motion get fewer people.
  const density = useMemo(() => QUALITY[deviceQuality()].ambient * (reduced ? 0.7 : 1), [reduced]);

  const world = useMemo(() => {
    const sea = layoutSea(slots, seaObstacles(slots, seaTaken), density);
    const lanes = buildLanes(slots, curve);
    const street = layoutStreet(lanes, density);
    const swimmers: SeaEntity[] = sea.filter((e) => e.kind === 'swimmer' || e.kind === 'waver');
    const pick = (k: SeaEntity['kind']): SeaEntity[] => sea.filter((e) => e.kind === k);
    const sorted = sortWalkers(street.folks);
    const cross: CrossState[] = street.crossers.map((c, i) => ({ u: i % 2 ? 1 : -1, dir: i % 2 ? -1 : 1, wait: 1 + i * 1.3 }));
    return {
      lanes,
      street,
      sorted,
      cross,
      crossIndex: new Map(street.crossers.map((c, i) => [c.folk, i])),
      sea: { swimmers, floaters: pick('floater'), boards: pick('board'), kayaks: pick('kayak'), rowboats: pick('rowboat'), all: sea },
    };
  }, [slots, curve, seaTaken, density]);

  const geo = useMemo(
    () => ({
      swimmer: swimmerGeometry(),
      arm: armGeometry(),
      floater: floaterGeometry(),
      board: boardGeometry(),
      kayak: kayakGeometry(),
      rowboat: rowboatGeometry(),
      ripple: rippleGeometry(),
      walkers: [walkerGeometry('none'), walkerGeometry('bag'), walkerGeometry('umbrella')],
      leg: legGeometry(),
      dog: dogGeometry(),
      bike: cyclistGeometry(),
      scooter: scooterGeometry(),
    }),
    [],
  );
  const rippleMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: false, toneMapped: false, side: THREE.DoubleSide }), []);

  const swim = useRef<THREE.InstancedMesh>(null);
  const arms = useRef<THREE.InstancedMesh>(null);
  const floaters = useRef<THREE.InstancedMesh>(null);
  const boards = useRef<THREE.InstancedMesh>(null);
  const kayaks = useRef<THREE.InstancedMesh>(null);
  const rowboats = useRef<THREE.InstancedMesh>(null);
  const ripples = useRef<THREE.InstancedMesh>(null);
  const walkers = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  const legs = useRef<THREE.InstancedMesh>(null);
  const dogs = useRef<THREE.InstancedMesh>(null);
  const bikes = useRef<THREE.InstancedMesh>(null);
  const scooters = useRef<THREE.InstancedMesh>(null);

  // Per-run scratch, allocated once.
  const scratch = useMemo(
    () => ({
      pose: { x: 0, z: 0, heading: 0 },
      lp: { x: 0, y: 0, z: 0, tx: 0, tz: 0 } satisfies LanePoint,
      base: new THREE.Matrix4(),
      part: new THREE.Matrix4(),
      walk: world.cross.map(() => 0),
      last: 0,
    }),
    [world],
  );

  // Outfit and hull colors, set once.
  useLayoutEffect(() => {
    const paint = (mesh: THREE.InstancedMesh | null, count: number, color: (i: number) => string): void => {
      if (!mesh) return;
      for (let i = 0; i < count; i++) mesh.setColorAt(i, tmpC.set(color(i)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    const s = world.sea;
    paint(swim.current, s.swimmers.length, (i) => SEA_TINTS[s.swimmers[i]!.tint]!);
    paint(floaters.current, s.floaters.length, (i) => SEA_TINTS[s.floaters[i]!.tint]!);
    paint(boards.current, s.boards.length, (i) => HULL_TINTS[s.boards[i]!.tint]!);
    paint(kayaks.current, s.kayaks.length, (i) => HULL_TINTS[s.kayaks[i]!.tint]!);
    paint(rowboats.current, s.rowboats.length, (i) => HULL_TINTS[s.rowboats[i]!.tint]!);
    const { folks, dogs: dogList } = world.street;
    world.sorted.slots.forEach((slot, i) => {
      const mesh = slot ? walkers[slot.mesh]!.current : null;
      if (slot && mesh) mesh.setColorAt(slot.index, tmpC.set(SHIRTS[folks[i]!.shirt]!));
    });
    walkers.forEach((w) => {
      if (w.current?.instanceColor) w.current.instanceColor.needsUpdate = true;
    });
    // Legs: two per walker, both in the walker's trousers.
    let leg = 0;
    folks.forEach((f, i) => {
      if (!world.sorted.slots[i] || !legs.current) return;
      legs.current.setColorAt(leg++, tmpC.set(TROUSERS[f.trousers]!));
      legs.current.setColorAt(leg++, tmpC.set(TROUSERS[f.trousers]!));
    });
    if (legs.current?.instanceColor) legs.current.instanceColor.needsUpdate = true;
    paint(dogs.current, dogList.length, (i) => FURS[dogList[i]!.fur]!);
    paint(bikes.current, world.sorted.bikes.length, (i) => SHIRTS[folks[world.sorted.bikes[i]!]!.shirt]!);
    paint(scooters.current, world.sorted.scooters.length, (i) => SHIRTS[folks[world.sorted.scooters[i]!]!.shirt]!);
  }, [world]);

  /**
   * Pose everyone for time t.
   * @param t - seconds
   * @param dt - seconds since the last pose (0 when posing once)
   * @param still - reduced motion: a fixed pose, no ripples
   */
  const pose = (t: number, dt: number, still: boolean): void => {
    const { pose: p, lp, base, part } = scratch;
    const sea = world.sea;
    let ripple = 0;
    /** One ripple ring under a thing on the water. */
    const ring = (x: number, z: number, e: SeaEntity): void => {
      const mesh = ripples.current;
      if (!mesh) return;
      const u = still ? 1 : (((t / RIPPLE_PERIOD) * (0.8 + e.rate) + e.phase) % 1 + 1) % 1;
      const r = still ? 0 : (RIPPLE_MIN + RIPPLE_GROW * u) * e.scale;
      mesh.setMatrixAt(ripple, tmpM.compose(tmpV.set(x, WATER_Y + RIPPLE_LIFT, z), tmpQ.identity(), tmpS.setScalar(Math.max(r, 1e-4))));
      mesh.setColorAt(ripple, tmpC.lerpColors(colA, colB, Math.min(1, u * 1.15)));
      ripple++;
    };

    // Swimmers (and wavers): head and shoulders bob, arms stroke or wave.
    sea.swimmers.forEach((e, i) => {
      seaPose(e, t, p);
      const bob = still ? 0 : Math.sin(t * 1.9 + e.phase) * 0.012;
      place(base, p.x, WATER_Y + 0.02 + bob, p.z, p.heading, still ? 0 : Math.sin(t * 1.3 + e.phase) * 0.06, e.scale);
      swim.current?.setMatrixAt(i, base);
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? -1 : 1;
        const stroke = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * STROKE_RATE + e.phase + k * Math.PI);
        if (e.kind === 'waver' && k === 1) hang(part, base, 0.09, 0.02, 0.02, -(WAVE_RAISE + (still ? 0 : 0.1 * Math.sin(t * 2))), still ? 0 : Math.sin(t * WAVE_RATE) * WAVE_SWEEP);
        else if (e.kind === 'waver') hang(part, base, -0.09, 0.0, 0.02, -0.2);
        else hang(part, base, side * 0.075, 0.015, 0.04, -(STROKE_LOW + (STROKE_HIGH - STROKE_LOW) * stroke));
        arms.current?.setMatrixAt(i * 2 + k, part);
      }
      ring(p.x, p.z, e);
    });
    sea.floaters.forEach((e, i) => {
      seaPose(e, t, p);
      const bob = still ? 0 : Math.sin(t * 1.4 + e.phase) * 0.015;
      place(base, p.x, WATER_Y + 0.01 + bob, p.z, still ? e.phase : e.phase + t * 0.12, still ? 0 : Math.sin(t * 1.1 + e.phase) * 0.05, e.scale);
      floaters.current?.setMatrixAt(i, base);
      ring(p.x, p.z, e);
    });
    const boat = (list: SeaEntity[], mesh: THREE.InstancedMesh | null, lift: number): void => {
      list.forEach((e, i) => {
        seaPose(e, t, p);
        const bob = still ? 0 : Math.sin(t * 1.5 + e.phase) * 0.012;
        place(base, p.x, WATER_Y + lift + bob, p.z, p.heading, still ? 0 : Math.sin(t * 1.2 + e.phase) * 0.05, e.scale);
        mesh?.setMatrixAt(i, base);
        ring(p.x, p.z, e);
      });
    };
    boat(sea.boards, boards.current, 0.005);
    boat(sea.kayaks, kayaks.current, 0.01);
    boat(sea.rowboats, rowboats.current, 0.02);

    // Street.
    const { folks, crossers } = world.street;
    const truckS = truckDistance(world.lanes, liveAt.current ?? 0);
    let leg = 0;
    folks.forEach((f, i) => {
      let s: number;
      let lateral: number = f.side;
      let heading: number;
      let walking = f.speed > 0;
      const ci = world.crossIndex.get(i);
      if (ci !== undefined) {
        const cs = world.cross[ci]!;
        if (!still) {
          const before = cs.u;
          stepCrosser(cs, dt, Math.abs(crossers[ci]!.s - truckS), STREET_LIFE.crossWait[0] + ((i * 0.37) % 1) * (STREET_LIFE.crossWait[1] - STREET_LIFE.crossWait[0]));
          walking = cs.u !== before;
          if (walking) scratch.walk[ci]! += dt * STREET_LIFE.crossSpeed;
        }
        s = crossers[ci]!.s;
        lateral = cs.u;
        lanePoint(world.lanes, s, lateral, lp);
        // Across the road: along the side vector, toward the kerb it is heading for.
        heading = Math.atan2(lp.tz * cs.dir, -lp.tx * cs.dir);
      } else {
        const r = pace(still ? REST_TIME : t, f);
        s = r.s;
        const dir = r.dir;
        lanePoint(world.lanes, s, lateral, lp);
        heading =
          f.length <= 0
            ? // A queue stands facing the road.
              Math.atan2(-f.side * lp.tz, f.side * lp.tx)
            : Math.atan2(lp.tx * dir, lp.tz * dir);
        if (f.length <= 0) {
          // Queues wait further from the road than walkers pass.
          const off = (STREET_LIFE.queueOffset - STREET_LIFE.lane) * f.side;
          lp.x += lp.tz * off;
          lp.z -= lp.tx * off;
        }
      }
      const step = ci !== undefined ? (scratch.walk[ci] ?? 0) / STRIDE : still ? 0 : ((t * f.speed) / STRIDE) * Math.PI + f.phase;
      const swing = walking && !still ? Math.sin(step * 2) : 0;
      const bounce = walking && !still ? Math.abs(Math.sin(step * 2)) * 0.012 : 0;
      const idle = !walking && !still ? Math.sin(t * 1.2 + f.phase) * 0.015 : 0;
      place(base, lp.x, lp.y + bounce, lp.z, heading, idle, f.scale);
      if (f.kind === 'walker') {
        const slot = world.sorted.slots[i]!;
        walkers[slot.mesh]!.current?.setMatrixAt(slot.index, base);
        for (const side of [-1, 1]) {
          hang(part, base, side * 0.03, WALKER.legLength, 0, swing * LEG_SWING * side);
          legs.current?.setMatrixAt(leg++, part);
        }
        if (f.dog >= 0) {
          const k = f.scale;
          // The dog trots behind its owner, a little to the side.
          place(part, lp.x - Math.sin(heading) * 0.32 * k + Math.cos(heading) * 0.1, lp.y + (walking && !still ? Math.abs(Math.sin(step * 3.2)) * 0.01 : 0), lp.z - Math.cos(heading) * 0.32 * k - Math.sin(heading) * 0.1, heading, 0, 0.9);
          dogs.current?.setMatrixAt(f.dog, part);
        }
      } else {
        const mesh = f.kind === 'cyclist' ? bikes.current : scooters.current;
        mesh?.setMatrixAt(world.sorted.rider[i]!, base);
      }
    });
    for (const m of [swim, arms, floaters, boards, kayaks, rowboats, ripples, ...walkers, legs, dogs, bikes, scooters]) {
      if (!m.current) continue;
      m.current.instanceMatrix.needsUpdate = true;
      if (m === ripples && m.current.instanceColor) m.current.instanceColor.needsUpdate = true;
    }
    if (ripples.current) ripples.current.count = ripple;
  };

  useLayoutEffect(() => {
    // The first frame for everyone, and the standing pose for reduced motion.
    pose(REST_TIME, 0, reduced);
    scratch.last = 0;
  }, [world, reduced]);

  useFrame(({ clock }) => {
    if (reduced) return;
    const t = clock.elapsedTime;
    // A hidden tab hands back one huge frame; cap it so crossers do not jump.
    const dt = Math.min(0.1, t - scratch.last);
    scratch.last = t;
    pose(t, dt, false);
  });

  const s = world.sea;
  const sorted = world.sorted;
  const walkerTotal = sorted.counts[0] + sorted.counts[1] + sorted.counts[2];
  const common = { raycast: () => null, frustumCulled: false } as const;
  return (
    <>
      {s.swimmers.length > 0 && (
        <>
          <instancedMesh key={`sw${s.swimmers.length}`} ref={swim} args={[geo.swimmer, lifeMat, s.swimmers.length]} {...common} />
          <instancedMesh key={`ar${s.swimmers.length}`} ref={arms} args={[geo.arm, lifeMat, s.swimmers.length * 2]} {...common} />
        </>
      )}
      {s.floaters.length > 0 && <instancedMesh key={`fl${s.floaters.length}`} ref={floaters} args={[geo.floater, lifeMat, s.floaters.length]} {...common} />}
      {s.boards.length > 0 && <instancedMesh key={`bo${s.boards.length}`} ref={boards} args={[geo.board, lifeMat, s.boards.length]} {...common} />}
      {s.kayaks.length > 0 && <instancedMesh key={`ka${s.kayaks.length}`} ref={kayaks} args={[geo.kayak, lifeMat, s.kayaks.length]} {...common} />}
      {s.rowboats.length > 0 && <instancedMesh key={`ro${s.rowboats.length}`} ref={rowboats} args={[geo.rowboat, lifeMat, s.rowboats.length]} {...common} />}
      {s.all.length > 0 && !reduced && <instancedMesh key={`ri${s.all.length}`} ref={ripples} args={[geo.ripple, rippleMat, s.all.length]} {...common} />}
      {sorted.counts.map((n, k) =>
        n > 0 ? <instancedMesh key={`w${k}${n}`} ref={walkers[k]} args={[geo.walkers[k]!, lifeMat, n]} {...common} /> : null,
      )}
      {walkerTotal > 0 && <instancedMesh key={`lg${walkerTotal}`} ref={legs} args={[geo.leg, lifeMat, walkerTotal * 2]} {...common} />}
      {world.street.dogs.length > 0 && <instancedMesh key={`dg${world.street.dogs.length}`} ref={dogs} args={[geo.dog, lifeMat, world.street.dogs.length]} {...common} />}
      {sorted.bikes.length > 0 && <instancedMesh key={`bk${sorted.bikes.length}`} ref={bikes} args={[geo.bike, lifeMat, sorted.bikes.length]} {...common} />}
      {sorted.scooters.length > 0 && <instancedMesh key={`sc${sorted.scooters.length}`} ref={scooters} args={[geo.scooter, lifeMat, sorted.scooters.length]} {...common} />}
    </>
  );
}
