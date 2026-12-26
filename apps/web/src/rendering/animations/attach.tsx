/**
 * The pieces Scene plugs into its own meshes: an item that lands and reacts on a station or in a
 * chef's hands, the chef's body motion and a customer stepping up. All of them only move meshes;
 * every frame they read the director's times and write transforms, with no allocations.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import type { Group, Mesh } from 'three';
import type { StationDef, Thing } from '@loco/shared';
import type { GameHost } from '../../features/play/host';
import { COOK, STATION, THING } from '../ids';
import { matteMat } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { ThingMesh } from '../Things';
import { BURSTS, getDirector } from './director';
import type { Arrival, StationFx } from './director';
import { emit } from './particles';
import { chefPose, restPose, turnToward } from './pose';
import { basketGeometry } from './props';
import { MS, arcLift, bump, easeOut, progress, squashY, stretchXZ } from './timing';

/** Time between spatters of something frying. */
const SIZZLE_MS = 380;
/** Time between dust puffs behind a dashing chef. */
const PUFF_MS = 45;

/**
 * Show the incoming item or what was there before, and squash it once it lands.
 * @param item - group holding the current thing
 * @param before - group holding the previous thing, if any
 * @param arrival - the pending landing
 * @param now - ms
 * @param reduced - no squash
 * @returns true while still in the air
 */
function land(item: Group, before: Group | null, arrival: Arrival | undefined, now: number, reduced: boolean): boolean {
  const flying = !!arrival && now < arrival.land;
  item.visible = !flying;
  if (before) before.visible = flying;
  const sy = arrival && !reduced ? squashY(progress(now, arrival.land, MS.squash)) : 1;
  item.scale.set(stretchXZ(sy), sy, stretchXZ(sy));
  return flying;
}

/**
 * Flip, dip, shudder, pop and chopping wobble, layered on the item's transform.
 * @param item - group to move
 * @param fx - the station's effect times
 * @param def - the station
 * @param thing - what sits on it
 * @param now - ms
 */
function react(item: Group, fx: StationFx, def: StationDef, thing: Thing, now: number): void {
  let x = 0;
  let y = 0;
  let tilt = 0;
  const flip = progress(now, fx.flipAt, MS.flip);
  if (flip < 1) {
    y += arcLift(flip, 0.55);
    tilt = easeOut(flip) * Math.PI * 2;
  }
  const cook = thing.kind === THING.ingredient ? thing.item.cook : undefined;
  if (def.kind === STATION.fryer) {
    // Down in the oil while raw, lifted out to drain once done.
    const dip = progress(now, fx.dipAt, MS.dip);
    y += cook === COOK.raw ? (dip < 1 ? 0.3 * (1 - easeOut(dip)) - 0.05 * dip : -0.05) : 0.12;
  }
  const pop = progress(now, fx.popAt, MS.flip);
  if (pop < 1) y += arcLift(pop, 0.3);
  const shudder = progress(now, fx.shudderAt, MS.shudder);
  if (shudder < 1) x += Math.sin(now * 0.09) * 0.07 * (1 - shudder);
  if (def.kind === STATION.grill && cook === COOK.raw) y += Math.abs(Math.sin(now * 0.045)) * 0.012;
  if (now < fx.chopUntil) x += Math.sin(now * 0.06) * 0.025;
  item.position.set(x, y, 0);
  item.rotation.x = tilt;
}

/**
 * Whatever sits on a station, animated.
 * @param props.host - running game
 * @param props.def - the station
 * @param props.thing - what is on it
 */
export function StationItem({ host, def, thing }: { host: GameHost; def: StationDef; thing: Thing }) {
  const director = getDirector(host);
  const reduced = usePrefersReducedMotion();
  const item = useRef<Group>(null);
  const prior = useRef<Group>(null);
  const basket = useRef<Mesh>(null);
  const key = useMemo(() => `s:${def.id}`, [def.id]);
  const before = director.arrival(key)?.before;

  useFrame(() => {
    const g = item.current;
    if (!g) return;
    const now = performance.now();
    const flying = land(g, prior.current, director.arrival(key), now, reduced);
    if (basket.current) basket.current.visible = !flying;
    if (reduced) return;
    const fx = director.station(def.id);
    react(g, fx, def, thing, now);
    if (basket.current) basket.current.position.y = g.position.y;
    const frying = thing.kind === THING.ingredient && thing.item.cook !== COOK.burnt;
    if (!flying && frying && (def.kind === STATION.grill || def.kind === STATION.fryer) && now >= fx.spatterAt) {
      fx.spatterAt = now + SIZZLE_MS;
      director.burstAt(BURSTS.spatter, def, 0.08);
    }
  });

  return (
    <>
      <group ref={item}>
        <ThingMesh thing={thing} />
      </group>
      {before && (
        <group ref={prior} visible={false}>
          <ThingMesh thing={before} />
        </group>
      )}
      {def.kind === STATION.fryer && <mesh ref={basket} geometry={basketGeometry()} material={matteMat} raycast={() => null} />}
    </>
  );
}

/**
 * What a chef carries, appearing when its flight lands.
 * @param props.host - running game
 * @param props.chefId - whose hands
 * @param props.thing - what is held
 */
export function HeldItem({ host, chefId, thing }: { host: GameHost; chefId: number; thing: Thing }) {
  const director = getDirector(host);
  const reduced = usePrefersReducedMotion();
  const item = useRef<Group>(null);
  const prior = useRef<Group>(null);
  const key = useMemo(() => `c:${chefId}`, [chefId]);
  const before = director.arrival(key)?.before;

  useFrame(() => {
    if (item.current) land(item.current, prior.current, director.arrival(key), performance.now(), reduced);
  });

  return (
    <>
      <group ref={item}>
        <ThingMesh thing={thing} />
      </group>
      {before && (
        <group ref={prior} visible={false}>
          <ThingMesh thing={before} />
        </group>
      )}
    </>
  );
}

/**
 * Move a chef: follow the engine position, turn to where it is going or what it is using, and
 * pose the body (walk lean and bob, reach, chop, refusal shake).
 * @param host - running game
 * @param id - chef index
 * @param group - positioned and turned
 * @param body - posed
 * @param carry - the held item's anchor, which follows the bob
 */
export function useChefMotion(
  host: GameHost,
  id: number,
  group: RefObject<Group | null>,
  body: RefObject<Group | null>,
  carry: RefObject<Group | null>,
): void {
  const reduced = usePrefersReducedMotion();
  const memo = useRef({ x: NaN, y: NaN, heading: 0, pose: restPose() });

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const director = getDirector(host);
    const fx = director.chef(id);
    const m = memo.current;
    const now = performance.now();
    const p = host.chefPos(id);
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    // NaN on the first frame compares false, so a chef does not start out "moving".
    const moving = Math.hypot(dx, dy) > 0.002;
    m.x = p.x;
    m.y = p.y;
    if (moving) m.heading = Math.atan2(dx, dy);
    else if (now < fx.faceUntil) m.heading = fx.faceAngle;
    g.position.set(p.x, 0, p.y);
    g.rotation.y = turnToward(g.rotation.y, m.heading, delta * 1000);

    const dashing = !!host.state.chefs[id]?.dashing;
    if (dashing && moving && !reduced && now >= fx.puffAt) {
      fx.puffAt = now + PUFF_MS;
      emit(director.pool, BURSTS.dash, p.x, 0.12, p.y);
    }

    const reach = progress(now, fx.reachAt, MS.reach);
    const shake = progress(now, fx.shakeAt, MS.shake);
    const pose = chefPose(
      {
        now,
        moving,
        dashing,
        chopping: now < fx.chopUntil,
        reach: reach < 1 ? reach : -1,
        shake: shake < 1 ? shake : -1,
        reduced,
      },
      m.pose,
    );
    const b = body.current;
    if (b) {
      b.position.y = pose.bobY;
      b.rotation.set(pose.lean, pose.twist, pose.roll);
      b.scale.set(pose.scaleXZ, pose.scaleY, pose.scaleXZ);
    }
    // The held item dips with a reach and bobs with the walk.
    if (carry.current) carry.current.position.y = 1.6 + pose.bobY - (reach < 1 && !reduced ? 0.12 * bump(reach) : 0);
  });
}

/**
 * How far behind its spot a newly arrived customer still is.
 * @param host - running game
 * @param ticketId - the customer's order
 * @param reduced - skip the walk
 * @returns z offset, 0 once arrived
 */
export function arrivalOffset(host: GameHost, ticketId: number, reduced: boolean): number {
  if (reduced) return 0;
  const t = progress(performance.now(), getDirector(host).customerBorn(ticketId), MS.arrive);
  return -0.9 * (1 - easeOut(t));
}
