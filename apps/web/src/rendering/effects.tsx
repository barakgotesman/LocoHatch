import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { smokeLevel } from '@loco/shared';
import type { LevelDef } from '@loco/shared';
import type { GameHost } from '../features/play/host';
import { useHud } from '../features/play/hudStore';
import { addMat, blobMat, decalGeometry } from './decals';
import { STATION, isHeatStation } from './ids';
import { glowMat, puffMat } from './materials';
import { stationTop } from './models/stations';
import { usePrefersReducedMotion } from './motion';
import type { Theme } from './theme';

/**
 * Scene-wide light and shadow effects: contact shadows under people, the glow and sparks of the
 * grills and fryers, and still pools of light on the floor. Display only: everything here reads
 * game state and draws it.
 */

const tmpMatrix = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpColor = new THREE.Color();
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** Heights above the floor; separated so decals never z-fight with the rug or each other. */
const SHADOW_Y = 0.02;
const POOL_Y = 0.011;

/** Widest contact shadow of a person, and the most people who can need one. */
const PERSON_SHADOW = 0.95;
const MAX_PEOPLE = 24;

/**
 * Write one flat decal instance.
 * @param mesh - instanced mesh
 * @param i - instance index
 * @param x - world x
 * @param y - world height
 * @param z - world z
 * @param w - width (x)
 * @param d - depth (z)
 */
function setDecal(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, w: number, d: number): void {
  mesh.setMatrixAt(i, tmpMatrix.compose(tmpPos.set(x, y, z), tmpQuat, tmpScale.set(w, 1, d)));
}

/**
 * A soft shadow under every chef and every waiting customer, so feet sit on the ground even
 * where the sun's shadow falls behind them. One draw call for all of them.
 * @param props.host - running game
 * @param props.customerSpot - x of a place in the customer queue
 * @param props.customerZ - z of the queue
 * @param props.tint - shadow color
 */
export function PeopleShadows({ host, customerSpot, customerZ, tint }: { host: GameHost; customerSpot: (slot: number) => number; customerZ: number; tint: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tickets = useHud((s) => s.tickets);
  useLayoutEffect(() => {
    blobMat.color.set(tint);
  }, [tint]);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let n = 0;
    for (const chef of host.state.chefs) {
      const p = host.chefPos(chef.id);
      setDecal(mesh, n++, p.x + 0.08, SHADOW_Y, p.y + 0.02, PERSON_SHADOW, PERSON_SHADOW * 0.85);
    }
    for (let i = 0; i < tickets.length && n < MAX_PEOPLE; i++) {
      const x = customerSpot(i);
      setDecal(mesh, n++, x + 0.08, SHADOW_Y, customerZ, PERSON_SHADOW, PERSON_SHADOW * 0.85);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[decalGeometry, blobMat, MAX_PEOPLE]} frustumCulled={false} raycast={() => null} />;
}

/** Glow tints over grill plates and fryer oil. */
const GLOW = { grill: new THREE.Color('#FF6A22'), oil: new THREE.Color('#FFB62E') } as const;
/** Glow strength: [over the hot surface, spilled on the floor] when idle and when cooking. */
const GLOW_IDLE = [0.05, 0.02] as const;
const GLOW_BUSY = [0.32, 0.34] as const;

/**
 * Fire-like flicker: unrelated sines, so it never visibly loops and never blinks hard.
 * @param t - seconds
 * @param i - station index, to desynchronise neighbours
 * @returns a factor around 1
 */
function flicker(t: number, i: number): number {
  return 0.86 + 0.09 * Math.sin(t * 9.1 + i * 2.7) * Math.sin(t * 3.7 + i) + 0.05 * Math.sin(t * 17 + i * 5);
}

/**
 * Warm glow over and around every grill and fryer, stronger and flickering while cooking. Steady
 * for players who prefer reduced motion.
 * @param props.level - level
 * @param props.host - running game
 */
export function HeatGlow({ level, host }: { level: LevelDef; host: GameHost }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const defs = level.stations.filter((s) => isHeatStation(s.kind));
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    defs.forEach((d, i) => {
      setDecal(mesh, i * 2, d.pos.x, stationTop(d.kind) + 0.045, d.pos.y, 1.15, 1.15);
      setDecal(mesh, i * 2 + 1, d.pos.x, POOL_Y + 0.004, d.pos.y + 0.15, 2.4, 2.2);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    defs.forEach((d, i) => {
      const busy = !!host.state.stations[d.id]?.thing;
      const base = d.kind === STATION.grill ? GLOW.grill : GLOW.oil;
      const k = busy && !reduced ? flicker(clock.elapsedTime, i) : 1;
      const [top, floor] = busy ? GLOW_BUSY : GLOW_IDLE;
      mesh.setColorAt(i * 2, tmpColor.copy(base).multiplyScalar(top * k));
      mesh.setColorAt(i * 2 + 1, tmpColor.copy(base).multiplyScalar(floor * k));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  if (defs.length === 0) return null;
  return <instancedMesh ref={ref} args={[decalGeometry, addMat, defs.length * 2]} frustumCulled={false} raycast={() => null} />;
}

const SPARKS_PER_STATION = 7;
const sparkGeometry = new THREE.IcosahedronGeometry(1, 0);
const SPARK = new THREE.Color('#FFD36B');
const BUBBLE = new THREE.Color('#FFF3BF');

/**
 * Sizzle: sparks hopping off a busy grill and bubbles popping on busy fryer oil. Pure motion, so
 * it is not drawn at all for reduced motion (steam already says "cooking" without moving).
 * @param props.level - level
 * @param props.host - running game
 */
export function Sizzle({ level, host }: { level: LevelDef; host: GameHost }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const defs = level.stations.filter((s) => isHeatStation(s.kind));
  const count = defs.length * SPARKS_PER_STATION;
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    let n = 0;
    defs.forEach((d, s) => {
      if (!host.state.stations[d.id]?.thing) return;
      const grill = d.kind === STATION.grill;
      for (let p = 0; p < SPARKS_PER_STATION; p++) {
        const t = clock.elapsedTime * (grill ? 1.7 : 1.3) + p * 0.618 + s * 0.31;
        const phase = t % 1;
        // A new spot every loop, from a cheap hash of the loop number.
        const a = (Math.floor(t) * 2.4 + p * 1.9) % (Math.PI * 2);
        const r = 0.22 + ((p * 37) % 13) / 100;
        const hop = Math.sin(phase * Math.PI) * (grill ? 0.3 : 0.05);
        const size = grill ? 0.03 * (1 - phase) : 0.045 * Math.sin(phase * Math.PI);
        tmpPos.set(d.pos.x + Math.cos(a) * r, stationTop(d.kind) + 0.01 + hop, d.pos.y + Math.sin(a) * r);
        mesh.setMatrixAt(n, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale.setScalar(size)));
        mesh.setColorAt(n, grill ? SPARK : BUBBLE);
        n++;
      }
    });
    // With nothing cooking the mesh draws zero instances, which three skips entirely.
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    // instanceColor must exist before the first render, or the shader compiles without it.
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, hidden);
      mesh.setColorAt(i, SPARK);
    }
    mesh.count = 0;
  }, [count, reduced]);
  if (reduced || count === 0) return null;
  return <instancedMesh ref={ref} args={[sparkGeometry, glowMat, count]} frustumCulled={false} raycast={() => null} />;
}

/** A still pool of light on the floor. */
interface Pool {
  x: number;
  z: number;
  w: number;
  d: number;
  color: string;
  strength: number;
}

/**
 * Daylight falling in through the hatch window and warm pools under the side-wall lamps: depth on
 * a flat floor without paying for real lights.
 * @param props.level - level
 * @param props.theme - active theme
 */
export function LightPools({ level, theme }: { level: LevelDef; theme: Theme }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const hatches = level.stations.filter((s) => s.kind === STATION.hatch);
  const cx = hatches.length ? hatches.reduce((sum, h) => sum + h.pos.x, 0) / hatches.length : (level.cols - 1) / 2;
  const { sun, bulb } = theme.light;
  const pools: Pool[] = [{ x: cx + 0.3, z: 1.1, w: hatches.length + 2.4, d: 2.6, color: sun, strength: 0.06 }];
  for (let z = 1.2; z < level.rows; z += 2.6) {
    for (const x of [-0.55, level.cols - 0.45]) pools.push({ x, z, w: 1.7, d: 1.7, color: bulb, strength: 0.09 });
  }
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    pools.forEach((p, i) => {
      setDecal(mesh, i, p.x, POOL_Y, p.z, p.w, p.d);
      mesh.setColorAt(i, tmpColor.set(p.color).multiplyScalar(p.strength));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh key={pools.length} ref={ref} args={[decalGeometry, addMat, pools.length]} frustumCulled={false} raycast={() => null} />;
}

const FLAMES_PER_STATION = 4;
const SMOKE_PER_STATION = 4;
const flameGeometry = new THREE.ConeGeometry(0.5, 1.6, 6);
const smokeGeometry = new THREE.IcosahedronGeometry(1, 1);
const FLAME_COLORS = [new THREE.Color('#FF4A1C'), new THREE.Color('#FF8A1F'), new THREE.Color('#FFD23F'), new THREE.Color('#FF6A22')] as const;
const SMOKE_COLOR = new THREE.Color('#5E5A58');

/**
 * Fire and its warning, drawn from state. Smoke puffs rise from a heat station whose burnt food is
 * about to ignite (the telegraph: a rising column that grows and sways, never colour alone), and
 * tall flame cones burn on a station that is on fire. Two instanced meshes, so two draw calls for
 * the whole level, and nothing at all on a level without fire. With reduced motion the shapes
 * stay (a still column and still flames) but do not move.
 * @param props.level - level
 * @param props.host - running game
 */
export function FireEffects({ level, host }: { level: LevelDef; host: GameHost }) {
  const flames = useRef<THREE.InstancedMesh>(null);
  const smoke = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const fire = level.fire;
  const defs = fire ? level.stations.filter((s) => isHeatStation(s.kind)) : [];
  useFrame(({ clock }) => {
    const fm = flames.current;
    const sm = smoke.current;
    if (!fire || !fm || !sm) return;
    const t = reduced ? 0 : clock.elapsedTime;
    let f = 0;
    let p = 0;
    defs.forEach((d, s) => {
      const st = host.state.stations[d.id];
      const top = stationTop(d.kind);
      if (st?.fire !== undefined) {
        for (let i = 0; i < FLAMES_PER_STATION; i++) {
          const a = (i / FLAMES_PER_STATION) * Math.PI * 2 + s;
          const r = i === 0 ? 0 : 0.2;
          const h = 0.34 + 0.12 * Math.sin(t * 11 + i * 2.1 + s) + (i === 0 ? 0.18 : 0);
          tmpPos.set(d.pos.x + Math.cos(a) * r, top + h * 0.8, d.pos.y + Math.sin(a) * r);
          fm.setMatrixAt(f, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale.set(0.3, h, 0.3)));
          fm.setColorAt(f, FLAME_COLORS[i % FLAME_COLORS.length]!);
          f++;
        }
      }
      const level01 = smokeLevel(fire, st);
      if (level01 > 0) {
        for (let i = 0; i < SMOKE_PER_STATION; i++) {
          // Each puff rises on its own phase; a stronger warning means bigger, higher puffs.
          const phase = reduced ? (i + 1) / (SMOKE_PER_STATION + 1) : (t * 0.6 + i / SMOKE_PER_STATION) % 1;
          const sway = reduced ? 0 : Math.sin(t * 7 + i * 1.7) * 0.05 * level01;
          const size = (0.08 + 0.16 * phase) * (0.5 + level01);
          tmpPos.set(d.pos.x + sway, top + 0.1 + phase * (0.5 + 0.7 * level01), d.pos.y + sway * 0.6);
          sm.setMatrixAt(p, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale.setScalar(size)));
          sm.setColorAt(p, SMOKE_COLOR);
          p++;
        }
      }
    });
    fm.count = f;
    sm.count = p;
    fm.instanceMatrix.needsUpdate = true;
    sm.instanceMatrix.needsUpdate = true;
    if (fm.instanceColor) fm.instanceColor.needsUpdate = true;
    if (sm.instanceColor) sm.instanceColor.needsUpdate = true;
  });
  useLayoutEffect(() => {
    // instanceColor must exist before the first render, or the shader compiles without it.
    for (const mesh of [flames.current, smoke.current]) {
      if (!mesh) continue;
      for (let i = 0; i < mesh.instanceMatrix.count; i++) {
        mesh.setMatrixAt(i, hidden);
        mesh.setColorAt(i, SMOKE_COLOR);
      }
      mesh.count = 0;
    }
  }, [defs.length]);
  if (!fire || defs.length === 0) return null;
  return (
    <>
      <instancedMesh ref={flames} args={[flameGeometry, glowMat, defs.length * FLAMES_PER_STATION]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={smoke} args={[smokeGeometry, puffMat, defs.length * SMOKE_PER_STATION]} frustumCulled={false} raycast={() => null} />
    </>
  );
}
