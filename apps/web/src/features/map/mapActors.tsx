import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { cyl, dome, rbox, ring, sphere } from '../../rendering/models/build';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { Baker, bands } from './bake';
import { DRAG_TAP_PX } from './mapCamera';
import type { Focus } from './mapCamera';
import { SLOT_COUNT, STOPS, padT } from './mapLayout';
import type { MapSlot } from './mapLayout';
import { LOCK_CELL, cloudMat, faceMat, glossMat, propMat } from './mapMaterials';
import { levelNumber } from './unlocks';
import type { Progress } from '../../storage/progress';

/**
 * Things that move or react on the map: level tokens with stars, the current-level flag, the
 * food truck, the cloud banks that hide locked levels, padlocks and birds. All display only; the
 * owner decides which levels are open and what a tap means.
 */

// --- Tunables (presentation only) ---------------------------------------------------------
/** Truck speed in pads per second. */
const TRUCK_PADS_PER_SEC = 2.4;
const REVEAL_SEC = 1.5;
/** Pause before the clouds part, so the player sees them first. */
const REVEAL_DELAY_SEC = 0.35;
const SHAKE_SEC = 0.45;
export const PAD_RADIUS = 0.72;
/** Token body height; a starred token stands a bit taller, so "done" reads by shape too. */
const PAD_HEIGHT = 0.28;
const STARRED_SCALE_Y = 1.3;
const STARS_PER_PAD = 3;
const LOCK_Y = 1.75;
/** How far behind its pad the truck parks along the road. */
const TRAIL = 1.15;

const COLOR = {
  lockedPad: '#8A93B8',
  starEarned: '#FFC629',
  starEmpty: '#E3E6FA',
  starOutline: '#4A2F86',
  ring: '#FFF2A8',
  shadow: '#3A2275',
} as const;

/** Shared reveal state: which slot's clouds are parting and how far along (0..1). */
export interface RevealState {
  index: number;
  p: number;
  done: boolean;
}

const tmpM = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpC = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Chunky token: a dark skirt, a body and a rounded top lip. Drawn white-ish and tinted per
 * instance, so one geometry serves every region's color.
 * @returns token geometry, base at y = 0
 */
function buildTokenBody(): THREE.BufferGeometry {
  const R = PAD_RADIUS;
  return new Baker()
    .add(cyl(R + 0.1, R + 0.13, 0.1, 30), '#6E6E78', { pos: [0, 0.05, 0] })
    .add(cyl(R, R + 0.05, PAD_HEIGHT - 0.1, 30), '#E8E8E8', { pos: [0, 0.1 + (PAD_HEIGHT - 0.1) / 2, 0] })
    .add(ring(R - 0.02, 0.06, 30), '#FFFFFF', { pos: [0, PAD_HEIGHT - 0.01, 0] })
    .build();
}

/**
 * Token face: a flat disc whose atlas cell (number or padlock) is chosen per instance.
 * @param count - number of tokens
 * @returns disc geometry with an instanced `cell` attribute
 */
function buildTokenFace(count: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(PAD_RADIUS - 0.03, 36);
  // Lay it flat, number upright for a camera looking toward -z.
  g.rotateX(-Math.PI / 2);
  g.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  return g;
}

/**
 * Five-point puffy star facing the camera.
 * @param inner - inner radius ratio
 * @returns star geometry centred on the origin
 */
function buildStar(inner = 0.46): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.2 : 0.2 * inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 1 });
  g.translate(0, 0, -0.025);
  // Tilt back so the face looks up at the camera, which sits above and in front.
  g.rotateX(-0.75);
  return g;
}

/**
 * Padlock: gold body with a keyhole and a steel shackle; shown over the clouds of locked levels.
 * @returns lock geometry, base at y = 0
 */
function buildLock(): THREE.BufferGeometry {
  const b = new Baker();
  b.add(new THREE.TorusGeometry(0.15, 0.045, 8, 16, Math.PI), '#C9CFEA', { pos: [0, 0.4, 0] });
  b.add(cyl(0.045, 0.045, 0.14, 8), '#C9CFEA', { pos: [-0.15, 0.34, 0] });
  b.add(cyl(0.045, 0.045, 0.14, 8), '#C9CFEA', { pos: [0.15, 0.34, 0] });
  b.add(rbox(0.5, 0.38, 0.22, 0.08), '#FFB72B', { pos: [0, 0.19, 0] });
  b.add(rbox(0.5, 0.07, 0.23, 0.03), '#E0891A', { pos: [0, 0.06, 0] });
  b.add(cyl(0.05, 0.05, 0.03, 10), '#4A2F86', { pos: [0, 0.23, 0.115], rot: [Math.PI / 2, 0, 0] });
  b.add(rbox(0.05, 0.12, 0.03, 0.01), '#4A2F86', { pos: [0, 0.15, 0.115] });
  return b.build();
}

/**
 * The "you are here" flag: pole, gold ball and a fluttering red pennant.
 * @returns flag geometry (with sway motion), base at y = 0
 */
function buildFlag(): THREE.BufferGeometry {
  const b = new Baker();
  b.add(cyl(0.03, 0.04, 1.3, 6), '#FFFFFF', { pos: [0, 0.65, 0] });
  b.add(sphere(0.07, 8, 6), '#FFC629', { pos: [0, 1.33, 0] });
  b.add(rbox(0.5, 0.3, 0.03, 0.01), bands('#FF3D5A', '#FFFFFF', 0.12, 'x'), { pos: [0.27, 1.12, 0] }, { sway: 0.16 });
  return b.build();
}

/**
 * The food truck: red body, cream roof, striped awnings, big wheels, a burger on the roof.
 * Faces +z, the direction of travel once rotated to the road tangent.
 * @returns merged geometry, wheels on y = 0
 */
function buildTruck(): THREE.BufferGeometry {
  const b = new Baker();
  // Box body with a lower stripe, cab at the front, windshield, roof slab.
  b.add(rbox(0.66, 0.5, 1.0, 0.1), '#FF4D4D', { pos: [0, 0.4, -0.08] });
  b.add(rbox(0.68, 0.1, 1.02, 0.04), '#FFC629', { pos: [0, 0.22, -0.08] });
  b.add(rbox(0.6, 0.34, 0.34, 0.1), '#FF4D4D', { pos: [0, 0.32, 0.56] });
  b.add(rbox(0.5, 0.17, 0.05, 0.03), '#BFEFFF', { pos: [0, 0.42, 0.7], rot: [-0.15, 0, 0] });
  b.add(rbox(0.7, 0.06, 1.04, 0.03), '#FFF3DC', { pos: [0, 0.68, -0.08] });
  b.add(rbox(0.5, 0.05, 0.12, 0.02), '#FFC629', { pos: [0, 0.2, 0.74] });
  for (const side of [-1, 1]) {
    // Serving hatch with a striped awning and a little counter.
    b.add(rbox(0.04, 0.2, 0.5, 0.01), '#2B2250', { pos: [side * 0.335, 0.46, -0.16] });
    b.add(rbox(0.16, 0.025, 0.56, 0.01), '#FFF3DC', { pos: [side * 0.38, 0.36, -0.16] });
    b.add(rbox(0.26, 0.04, 0.62, 0.015), bands('#2EC5E6', '#FFFFFF', 0.1, 'z'), { pos: [side * 0.4, 0.62, -0.16], rot: [0, 0, side * 0.35] });
    b.add(rbox(0.04, 0.05, 0.18, 0.01), '#FFF3DC', { pos: [side * 0.34, 0.38, -0.46] });
    for (const z of [-0.4, 0.5]) {
      b.add(cyl(0.17, 0.17, 0.13, 14), '#2B2250', { pos: [side * 0.3, 0.17, z], rot: [0, 0, Math.PI / 2] });
      b.add(cyl(0.085, 0.085, 0.14, 10), '#FFC629', { pos: [side * 0.3, 0.17, z], rot: [0, 0, Math.PI / 2] });
    }
  }
  // Roof burger sign.
  b.add(dome(0.22, 12), '#F2A650', { pos: [0, 0.99, -0.08], scale: [1, 0.9, 1] });
  b.add(cyl(0.23, 0.23, 0.05, 12), '#7A3E1D', { pos: [0, 0.96, -0.08] });
  b.add(cyl(0.24, 0.24, 0.03, 12), '#5DD35A', { pos: [0, 0.925, -0.08] });
  b.add(cyl(0.22, 0.2, 0.06, 12), '#F2A650', { pos: [0, 0.88, -0.08] });
  for (const z of [-0.3, 0.14]) b.add(cyl(0.02, 0.02, 0.2, 5), '#FFFFFF', { pos: [0, 0.78, z] });
  b.add(sphere(0.045, 6, 4), '#FFC629', { pos: [0.04, 1.14, -0.1] });
  return b.build();
}

/**
 * Tap on a pad instance.
 * @param slots - pads
 * @param onPad - handler
 * @returns event handler for the instanced mesh
 */
function padTap(slots: readonly MapSlot[], onPad: (slot: MapSlot) => void) {
  return (e: ThreeEvent<MouseEvent>) => {
    // r3f reports how far the pointer travelled since pointerdown; a drag is not a tap.
    if (e.delta > DRAG_TAP_PX || e.instanceId === undefined) return;
    e.stopPropagation();
    const slot = slots[e.instanceId];
    if (slot) onPad(slot);
  };
}

/**
 * Level tokens (body, number face, shadow), star slots, the current-level ring and flag. Locked
 * tokens are lower and grey; starred tokens stand taller. Locked tokens shake when tapped.
 * @param props.slots - all pads
 * @param props.open - open level ids
 * @param props.progress - stars
 * @param props.selected - selected level id
 * @param props.onPad - tap on a pad
 * @param props.shakes - shake start times by slot index
 * @param props.reveal - shared reveal state (the revealing token pops up)
 */
export function Tokens({
  slots,
  open,
  progress,
  selected,
  onPad,
  shakes,
  reveal,
}: {
  slots: readonly MapSlot[];
  open: ReadonlySet<string>;
  progress: Progress;
  selected: string;
  onPad: (slot: MapSlot) => void;
  shakes: React.RefObject<Map<number, number>>;
  reveal: React.RefObject<RevealState>;
}) {
  const bodyGeo = useMemo(buildTokenBody, []);
  const faceGeo = useMemo(() => buildTokenFace(slots.length), [slots.length]);
  const starGeo = useMemo(() => buildStar(), []);
  const outlineGeo = useMemo(() => buildStar(0.5), []);
  const flagGeo = useMemo(buildFlag, []);
  const blobGeo = useMemo(() => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), []);
  const ringGeo = useMemo(() => new THREE.TorusGeometry(PAD_RADIUS + 0.2, 0.07, 8, 40).rotateX(Math.PI / 2), []);
  const blobMat = useMemo(() => new THREE.MeshBasicMaterial({ color: COLOR.shadow, transparent: true, opacity: 0.3, depthWrite: false }), []);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: COLOR.ring, toneMapped: false }), []);
  const starMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }), []);
  const outlineMat = useMemo(() => new THREE.MeshStandardMaterial({ color: COLOR.starOutline, roughness: 0.8 }), []);
  const body = useRef<THREE.InstancedMesh>(null);
  const face = useRef<THREE.InstancedMesh>(null);
  const blobs = useRef<THREE.InstancedMesh>(null);
  const stars = useRef<THREE.InstancedMesh>(null);
  const outlines = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const flagRef = useRef<THREE.Mesh>(null);
  const reduced = usePrefersReducedMotion();
  const isOpen = (s: MapSlot): boolean => s.levelId !== null && open.has(s.levelId);
  const starsOf = (s: MapSlot): number => (s.levelId ? (progress.levels[s.levelId]?.stars ?? 0) : 0);

  useLayoutEffect(() => {
    const p = body.current;
    const st = stars.current;
    const cell = faceGeo.getAttribute('cell') as THREE.InstancedBufferAttribute;
    if (!p || !st) return;
    slots.forEach((s, i) => {
      p.setColorAt(i, tmpC.set(isOpen(s) ? STOPS[s.stop]!.pad : COLOR.lockedPad));
      // Locked and "coming soon" tokens show the padlock face; open ones show their number.
      cell.setX(i, isOpen(s) && s.levelId ? levelNumber(s.levelId) - 1 : LOCK_CELL);
      const earned = starsOf(s);
      for (let k = 0; k < STARS_PER_PAD; k++) {
        const idx = i * STARS_PER_PAD + k;
        st.setColorAt(idx, tmpC.set(k < earned ? COLOR.starEarned : COLOR.starEmpty));
      }
    });
    cell.needsUpdate = true;
    if (p.instanceColor) p.instanceColor.needsUpdate = true;
    if (st.instanceColor) st.instanceColor.needsUpdate = true;
    // isOpen and starsOf only read `open` and `progress`, which are listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, open, progress, faceGeo]);

  useFrame(({ clock }) => {
    const p = body.current;
    const f = face.current;
    const bl = blobs.current;
    const st = stars.current;
    const ol = outlines.current;
    if (!p || !f || !bl || !st || !ol) return;
    const now = clock.elapsedTime;
    slots.forEach((s, i) => {
      const startedAt = shakes.current.get(i);
      let dx = 0;
      let bump = 1;
      if (startedAt !== undefined) {
        const age = now - startedAt;
        if (age > SHAKE_SEC) shakes.current.delete(i);
        // A side-to-side shake says "not yet"; reduced motion gets a single gentle bump instead.
        else if (reduced) bump = 1 + 0.15 * Math.sin((age / SHAKE_SEC) * Math.PI);
        else dx = Math.sin(age * 50) * 0.12 * (1 - age / SHAKE_SEC);
      }
      const unlockedNow = isOpen(s);
      const earned = starsOf(s);
      const revealing = reveal.current.index === i && !reveal.current.done;
      // The freshly opened token hops up as the clouds clear (a bump, not a color change).
      const pop = revealing ? 1 + 0.3 * Math.sin(Math.min(1, reveal.current.p * 1.4) * Math.PI) : 1;
      const sy = (unlockedNow ? (earned > 0 ? STARRED_SCALE_Y : 1) : 0.6) * pop;
      const x = s.pos.x + dx;
      const y = s.pos.y;
      tmpQ.identity();
      p.setMatrixAt(i, tmpM.compose(tmpV.set(x, y, s.pos.z), tmpQ, tmpS.set(bump, sy, bump)));
      f.setMatrixAt(i, tmpM.compose(tmpV.set(x, y + (PAD_HEIGHT + 0.012) * sy, s.pos.z), tmpQ, tmpS.set(bump, 1, bump)));
      bl.setMatrixAt(i, tmpM.compose(tmpV.set(s.pos.x + 0.2, y + 0.012, s.pos.z - 0.12), tmpQ, tmpS.set(PAD_RADIUS * 1.35, 1, PAD_RADIUS * 1.35)));
      for (let k = 0; k < STARS_PER_PAD; k++) {
        const idx = i * STARS_PER_PAD + k;
        if (!unlockedNow) {
          st.setMatrixAt(idx, ZERO);
          ol.setMatrixAt(idx, ZERO);
          continue;
        }
        // Earned stars are big and gold; missing ones are small, dim slots, so the count reads
        // without color. The middle star rides higher, like a little crown.
        const got = k < earned;
        const scale = (got ? 1.1 : 0.7) * bump;
        tmpV.set(s.pos.x + (k - 1) * 0.5, y + 0.62 * sy + (k === 1 ? 0.14 : 0), s.pos.z + 1.15);
        st.setMatrixAt(idx, tmpM.compose(tmpV, tmpQ, tmpS.setScalar(scale)));
        tmpV.z -= 0.05;
        ol.setMatrixAt(idx, tmpM.compose(tmpV, tmpQ, tmpS.setScalar(scale * 1.2)));
      }
    });
    p.instanceMatrix.needsUpdate = true;
    f.instanceMatrix.needsUpdate = true;
    bl.instanceMatrix.needsUpdate = true;
    st.instanceMatrix.needsUpdate = true;
    ol.instanceMatrix.needsUpdate = true;
    const target = slots.find((s) => s.levelId === selected);
    const ringMesh = ringRef.current;
    const flagMesh = flagRef.current;
    if (target) {
      const tall = (progress.levels[selected]?.stars ?? 0) > 0 ? STARRED_SCALE_Y : 1;
      if (ringMesh) {
        ringMesh.position.set(target.pos.x, target.pos.y + PAD_HEIGHT * tall + 0.03, target.pos.z);
        ringMesh.scale.setScalar(reduced ? 1 : 1 + 0.07 * Math.sin(now * 4));
      }
      if (flagMesh) flagMesh.position.set(target.pos.x - 0.98, target.pos.y, target.pos.z - 0.2);
    }
  });

  const tap = padTap(slots, onPad);
  return (
    <>
      <instancedMesh ref={blobs} args={[blobGeo, blobMat, slots.length]} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={body} args={[bodyGeo, glossMat, slots.length]} onClick={tap} frustumCulled={false} />
      <instancedMesh ref={face} args={[faceGeo, faceMat, slots.length]} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={outlines} args={[outlineGeo, outlineMat, slots.length * STARS_PER_PAD]} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={stars} args={[starGeo, starMat, slots.length * STARS_PER_PAD]} raycast={() => null} frustumCulled={false} />
      <mesh ref={ringRef} geometry={ringGeo} material={ringMat} raycast={() => null} />
      <mesh ref={flagRef} geometry={flagGeo} material={propMat} raycast={() => null} />
    </>
  );
}

/** One puff of a cloud bank. */
interface Puff {
  /** Slot that owns this puff (decides when it parts). */
  slot: number;
  /** Centre of the bank this puff belongs to, and its offset from it. */
  cx: number;
  cy: number;
  cz: number;
  ox: number;
  oy: number;
  oz: number;
  r: number;
  /** 0..1 staggers the part so the bank tears open instead of vanishing at once. */
  stagger: number;
  phase: number;
}

/**
 * Lay out cumulus puffs for each covered slot, plus connector puffs between neighbours, so a
 * run of locked levels reads as one thick bank. Layers: wide base, a middle tier, a bright crown.
 * @param slots - pads
 * @param covered - covered slot indexes (ascending)
 * @returns puffs
 */
function layoutPuffs(slots: readonly MapSlot[], covered: readonly number[]): Puff[] {
  const out: Puff[] = [];
  const coveredSet = new Set(covered);
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const add = (slot: number, c: THREE.Vector3, ox: number, oy: number, oz: number, r: number): void => {
    out.push({ slot, cx: c.x, cy: c.y, cz: c.z, ox, oy, oz, r, stagger: rnd(), phase: rnd() * 6 });
  };
  for (const i of covered) {
    const s = slots[i]!;
    const c = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z);
    // Wide base ring.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + rnd() * 0.4;
      const d = 0.95 + rnd() * 0.35;
      add(i, c, Math.cos(a) * d, 0.42, Math.sin(a) * d * 0.9, 0.62 + rnd() * 0.3);
    }
    // Middle tier.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rnd();
      add(i, c, Math.cos(a) * 0.5, 0.9 + rnd() * 0.2, Math.sin(a) * 0.45, 0.62 + rnd() * 0.25);
    }
    // Crown.
    add(i, c, 0.05, 1.25, 0, 0.7);
    add(i, c, -0.35, 1.1, 0.2, 0.5);
    // Connector toward the next covered slot.
    if (coveredSet.has(i + 1)) {
      const n = slots[i + 1]!;
      const mid = new THREE.Vector3((s.pos.x + n.pos.x) / 2, (s.pos.y + n.pos.y) / 2, (s.pos.z + n.pos.z) / 2);
      add(i, mid, -0.7, 0.45, 0, 0.7);
      add(i, mid, 0.7, 0.5, 0.1, 0.72);
      add(i, mid, 0, 0.85, 0, 0.75);
      add(i, mid, 0.1, 0.4, 0.3, 0.65);
    }
  }
  return out;
}

/**
 * Cloud banks over every locked slot and the one being revealed, with a padlock riding on each.
 * The revealed bank tears open: puffs fly outward and up in staggered order and shrink away, the
 * padlock pops and vanishes, then the token hops.
 * @param props.slots - all pads
 * @param props.covered - slot indexes under clouds
 * @param props.revealIndex - slot whose clouds part now, or -1
 * @param props.reveal - shared state written here, read by the tokens
 * @param props.shakes - shake times (locks shake with their token)
 * @param props.onRevealDone - called once when the reveal ends
 */
export function Clouds({
  slots,
  covered,
  revealIndex,
  reveal,
  shakes,
  onRevealDone,
}: {
  slots: readonly MapSlot[];
  covered: readonly number[];
  revealIndex: number;
  reveal: React.RefObject<RevealState>;
  shakes: React.RefObject<Map<number, number>>;
  onRevealDone?: () => void;
}) {
  const puffs = useMemo(() => layoutPuffs(slots, covered), [slots, covered]);
  const puffGeo = useMemo(() => new THREE.SphereGeometry(1, 14, 10), []);
  const lockGeo = useMemo(buildLock, []);
  const puffRef = useRef<THREE.InstancedMesh>(null);
  const lockRef = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const revealStart = useRef<number | null>(null);

  useEffect(() => {
    revealStart.current = null;
    reveal.current.index = revealIndex;
    reveal.current.p = 0;
    reveal.current.done = false;
  }, [revealIndex, reveal]);

  useFrame(({ clock }) => {
    const mesh = puffRef.current;
    const locks = lockRef.current;
    if (!mesh || !locks) return;
    const now = clock.elapsedTime;
    const rv = reveal.current;
    let p = 0;
    if (revealIndex >= 0 && !rv.done) {
      revealStart.current ??= now;
      p = THREE.MathUtils.clamp((now - revealStart.current - REVEAL_DELAY_SEC) / REVEAL_SEC, 0, 1);
      rv.p = p;
      if (p >= 1) {
        rv.done = true;
        onRevealDone?.();
      }
    }
    puffs.forEach((pf, i) => {
      const revealing = pf.slot === revealIndex;
      if (revealing && rv.done) {
        mesh.setMatrixAt(i, ZERO);
        return;
      }
      // Idle drift is a slow bob; off for reduced motion.
      const bob = reduced ? 0 : Math.sin(now * 0.7 + pf.phase) * 0.06;
      // Each puff starts parting at its own moment, then eases out (fast first, soft end).
      const local = revealing ? THREE.MathUtils.clamp((p - pf.stagger * 0.4) / 0.6, 0, 1) : 0;
      const e = 1 - (1 - local) * (1 - local);
      const out = 1 + e * 2.6;
      const len = Math.hypot(pf.ox, pf.oz) || 1;
      tmpV.set(pf.cx + pf.ox * out + (pf.ox / len) * e * 0.8, pf.cy + pf.oy + bob + e * 1.6, pf.cz + pf.oz * out + (pf.oz / len) * e * 0.8);
      const shrink = 1 - local * local;
      mesh.setMatrixAt(i, tmpM.compose(tmpV, tmpQ.identity(), tmpS.set(pf.r * shrink, pf.r * 0.84 * shrink, pf.r * shrink)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    // Padlocks ride on the bank; the revealing one pops up and shrinks away in the first half.
    covered.forEach((slotIndex, ci) => {
      const s = slots[slotIndex]!;
      const revealing = slotIndex === revealIndex;
      if (revealing && (rv.done || p > 0.55)) {
        locks.setMatrixAt(ci, ZERO);
        return;
      }
      let dx = 0;
      const startedAt = shakes.current.get(slotIndex);
      if (startedAt !== undefined && !reduced) dx = Math.sin((now - startedAt) * 50) * 0.1 * Math.max(0, 1 - (now - startedAt) / SHAKE_SEC);
      const bob = reduced ? 0 : Math.sin(now * 1.6 + slotIndex) * 0.05;
      const k = revealing ? 1 + Math.sin(Math.min(1, p / 0.55) * Math.PI) * 0.5 : 1;
      locks.setMatrixAt(ci, tmpM.compose(tmpV.set(s.pos.x + dx, s.pos.y + LOCK_Y + bob + (revealing ? p * 1.2 : 0), s.pos.z), tmpQ.identity(), tmpS.setScalar(1.15 * k * (revealing ? 1 - p / 0.55 * 0.5 : 1))));
    });
    locks.instanceMatrix.needsUpdate = true;
  });

  if (covered.length === 0) return null;
  return (
    <>
      <instancedMesh key={puffs.length} ref={puffRef} args={[puffGeo, cloudMat, puffs.length]} raycast={() => null} frustumCulled={false} />
      <instancedMesh key={`l${covered.length}`} ref={lockRef} args={[lockGeo, glossMat, covered.length]} raycast={() => null} frustumCulled={false} />
    </>
  );
}

/**
 * The truck: drives along the road toward the selected pad at a steady speed, facing the way it
 * goes, bouncing on its wheels; snaps there with reduced motion. Pulls the camera along unless
 * the player is dragging.
 * @param props.curve - road
 * @param props.targetIndex - pad to reach
 * @param props.focus - shared camera focus
 * @param props.lift - ground height under a road z
 * @param props.onArrive - reached the target pad
 */
export function Truck({
  curve,
  targetIndex,
  focus,
  lift,
  onArrive,
}: {
  curve: THREE.CatmullRomCurve3;
  targetIndex: number;
  focus: React.RefObject<Focus>;
  lift: (z: number) => number;
  onArrive: (index: number) => void;
}) {
  const geometry = useMemo(buildTruck, []);
  const ref = useRef<THREE.Mesh>(null);
  const t = useRef(padT(targetIndex));
  const arrived = useRef<number | null>(null);
  const reduced = usePrefersReducedMotion();
  const p = useMemo(() => new THREE.Vector3(), []);
  const tan = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    // A new target means a new drive: hand the camera back to the truck.
    focus.current.manual = false;
  }, [targetIndex, focus]);

  useFrame(({ clock }, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const goal = padT(targetIndex);
    const diff = goal - t.current;
    const step = (TRUCK_PADS_PER_SEC / Math.max(1, SLOT_COUNT - 1)) * delta;
    const moving = Math.abs(diff) > 1e-4;
    t.current = reduced || Math.abs(diff) <= step ? goal : t.current + Math.sign(diff) * step;
    curve.getPoint(t.current, p);
    // Tangent from the raw parameter matches getPoint; reverse it when driving back down.
    curve.getTangent(THREE.MathUtils.clamp(t.current, 0, 1), tan);
    if (diff < 0) tan.negate();
    // Sits on the token when parked there (token top), on the road otherwise.
    const base = lift(p.z) + 0.12;
    // Bounce: two quick hops per wheel turn and a little pitch, only while driving and only when
    // motion is allowed; the truck still arrives, it just does not wobble.
    const bounce = moving && !reduced ? Math.abs(Math.sin(clock.elapsedTime * 15)) * 0.05 : 0;
    // Parks on the road just before the token, so the token's number stays visible: the truck
    // trails its pad by a fixed distance along the road direction.
    const fwd = tan.clone();
    if (diff < 0) fwd.negate();
    mesh.position.set(p.x - fwd.x * TRAIL, base + bounce, p.z - fwd.z * TRAIL);
    mesh.rotation.x = moving && !reduced ? Math.sin(clock.elapsedTime * 15) * 0.03 : 0;
    if (moving || arrived.current === null) mesh.rotation.y = Math.atan2(tan.x, tan.z);
    if (!focus.current.manual) focus.current.z = p.z;
    if (t.current === goal && arrived.current !== targetIndex) {
      arrived.current = targetIndex;
      onArrive(targetIndex);
    }
  });
  return <mesh ref={ref} geometry={geometry} material={glossMat} scale={1.0} rotation-order="YXZ" raycast={() => null} />;
}

/**
 * A small flock that crosses the screen high above the map, following the camera's focus. Wings
 * flap by squashing the flock mesh; hidden under reduced motion.
 * @param props.focus - shared camera focus
 */
export function Birds({ focus }: { focus: React.RefObject<Focus> }) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const b = new Baker();
    const spots: [number, number, number][] = [[0, 0, 0], [-0.55, 0.05, 0.35], [0.5, -0.04, 0.45], [-1.0, 0.1, 0.9], [0.95, 0, 0.95]];
    for (const [x, y, z] of spots) {
      b.add(sphere(0.07, 6, 4), '#FFFFFF', { pos: [x, y, z], scale: [1, 0.8, 1.6] });
      for (const side of [-1, 1]) b.add(rbox(0.26, 0.015, 0.1, 0.005), '#FFFFFF', { pos: [x + side * 0.14, y + 0.03, z], rot: [0, 0, side * 0.35] });
    }
    return b.build();
  }, []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const now = clock.elapsedTime;
    // One crossing takes 24 s; the flock is placed relative to the view so it is always seen.
    const u = (now / 24) % 1;
    m.position.set(-6 + u * 12, 3.2 + Math.sin(now * 0.8) * 0.15, focus.current.z - 2.5 + Math.sin(u * 6.28) * 0.6);
    m.scale.set(1.2, 0.7 + 0.5 * Math.abs(Math.sin(now * 9)), 1.2);
    m.rotation.y = Math.PI / 2;
  });
  if (reduced) return null;
  return <mesh ref={ref} geometry={geometry} material={propMat} raycast={() => null} frustumCulled={false} />;
}
