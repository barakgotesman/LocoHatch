import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Progress } from '../../storage/progress';
import { matteMat } from '../../rendering/materials';
import { ModelBuilder, cyl, decoRandom, dome, rbox, ring, sphere } from '../../rendering/models/build';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { ACTIVE_THEME } from '../../rendering/theme';
import { MAP_PROP, PAD_SPACING, SLOT_COUNT, STOPS, buildRoad, buildSlots, padT } from './mapLayout';
import type { MapPropKind, MapSlot } from './mapLayout';

/**
 * The 3D road-trip map: a winding road up the screen, one pad per level slot, a food truck that
 * drives between pads, and clouds over slots that are not open. Display only: which levels are
 * open comes in as props, and taps are reported up; nothing here decides progress.
 */

// --- Tunables (presentation only) ---------------------------------------------------------
const FOV = 40;
const ELEVATION = (56 * Math.PI) / 180;
/** Half width of the world that must fit across a portrait screen. */
const VIEW_HALF_WIDTH = 3.6;
const MIN_CAMERA_DIST = 11;
/** Truck speed in pads per second. */
const TRUCK_PADS_PER_SEC = 2.4;
/** A pointer that travelled further than this (px) was a drag, not a tap. */
const DRAG_TAP_PX = 8;
const REVEAL_SEC = 1.2;
/** Pause before the clouds blow away, so the player sees them first. */
const REVEAL_DELAY_SEC = 0.4;
const SHAKE_SEC = 0.45;
const PAD_RADIUS = 0.72;
const PAD_HEIGHT = 0.18;
const LOCKED_PAD_SCALE_Y = 0.45;
const ROAD_WIDTH = 0.95;
const GROUND_WIDTH = 18;
/** Ground extends this far before the first pad and after the last. */
const GROUND_MARGIN = 7;
const PROPS_PER_STOP = 10;
const STARS_PER_PAD = 3;
const CLOUD_PUFFS: readonly [number, number, number, number][] = [
  // x, y, z, radius around the pad centre
  [0, 0.75, 0, 0.75],
  [-0.65, 0.55, 0.2, 0.55],
  [0.65, 0.6, -0.1, 0.6],
  [0.1, 1.0, -0.35, 0.55],
  [-0.35, 0.5, -0.55, 0.5],
  [0.4, 0.5, 0.55, 0.5],
];

const COLOR = {
  sky: '#A9D3F5',
  road: '#5B5F6E',
  roadEdge: '#EDE6D6',
  roadDash: '#FFD866',
  lockedPad: '#9AA0AE',
  starEarned: '#FFC629',
  starEmpty: '#4A4E5C',
  ring: '#FFC857',
  cloud: '#FFFFFF',
  lock: '#5A5F6E',
  signPost: '#7A5638',
  wheel: '#25262D',
  glass: '#2F3D5C',
} as const;

/** What the map tells its owner. */
export interface MapSceneProps {
  progress: Progress;
  /** Open level ids. */
  open: ReadonlySet<string>;
  /** Level the truck should be at (it drives there when this changes). */
  selected: string;
  /** A tap on an open pad. */
  onSelect: (levelId: string) => void;
  /** The truck reached the selected pad (or started on it). */
  onArrive?: (levelId: string) => void;
  /** Level whose clouds should blow away now (just unlocked). */
  revealLevelId?: string | null;
  /** The reveal animation finished. */
  onRevealDone?: () => void;
}

/** Shared mutable camera focus, so the truck and the drag handler can both steer the camera. */
interface Focus {
  z: number;
  /** True after the player dragged; the camera stops following the truck until it drives again. */
  manual: boolean;
}

/**
 * A flat strip that follows the road, as raw triangles with vertex colors.
 * @param curve - road curve
 * @param samples - points along the road
 * @param offset - sideways offset of the strip's centre
 * @param width - strip width
 * @param y - height above the ground
 * @param color - strip color
 * @param keep - which segments to keep (for dashes); all by default
 * @returns geometry with position, normal, uv and color
 */
function ribbon(
  curve: THREE.Curve<THREE.Vector3>,
  samples: number,
  offset: number,
  width: number,
  y: number,
  color: string,
  keep: (segment: number) => boolean = () => true,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const c = new THREE.Color(color);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const edge = (u: number): [THREE.Vector3, THREE.Vector3] => {
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    // Side vector in the ground plane, perpendicular to the direction of travel.
    const side = new THREE.Vector3(t.z, 0, -t.x).normalize();
    const mid = p.clone().addScaledVector(side, offset);
    return [mid.clone().addScaledVector(side, -width / 2).setY(y), mid.clone().addScaledVector(side, width / 2).setY(y)];
  };
  for (let i = 0; i < samples; i++) {
    if (!keep(i)) continue;
    const [a0, a1] = edge(i / samples);
    const [b0, b1] = edge((i + 1) / samples);
    pos.push(a0.x, a0.y, a0.z, b0.x, b0.y, b0.z, a1.x, a1.y, a1.z);
    pos.push(a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // Triangles may wind either way depending on the turn; force the normals straight up.
  const n = g.attributes.normal!;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const count = pos.length / 3;
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Ground slabs per stop, the road with edge lines and centre dashes, and sign posts: all merged
 * into one geometry (one draw call).
 * @param slots - pads
 * @param curve - road
 * @returns merged world geometry
 */
function buildWorld(slots: readonly MapSlot[], curve: THREE.Curve<THREE.Vector3>): THREE.BufferGeometry {
  const b = new ModelBuilder();
  let first = 0;
  STOPS.forEach((stop, si) => {
    const last = first + stop.levels - 1;
    const zStart = si === 0 ? slots[first]!.pos.z + GROUND_MARGIN : slots[first]!.pos.z + PAD_SPACING / 2;
    const zEnd = si === STOPS.length - 1 ? slots[last]!.pos.z - GROUND_MARGIN : slots[last]!.pos.z - PAD_SPACING / 2;
    b.add(rbox(GROUND_WIDTH, 0.2, zStart - zEnd, 0.05), stop.ground, { pos: [0, -0.1, (zStart + zEnd) / 2] });
    // Sign post at the start of the stretch; the emoji sign itself is a sprite.
    const signX = signPosition(slots, first).x;
    b.add(cyl(0.05, 0.06, 1.1, 8), COLOR.signPost, { pos: [signX, 0.55, signPosition(slots, first).z] });
    first = last + 1;
  });
  const samples = SLOT_COUNT * 24;
  b.addBaked(ribbon(curve, samples, 0, ROAD_WIDTH, 0.02, COLOR.road));
  for (const side of [-1, 1]) b.addBaked(ribbon(curve, samples, side * (ROAD_WIDTH / 2 - 0.05), 0.06, 0.025, COLOR.roadEdge));
  b.addBaked(ribbon(curve, samples, 0, 0.07, 0.03, COLOR.roadDash, (i) => i % 4 < 2));
  return b.build();
}

/**
 * Where a stop's sign stands: beside its first pad, on the outside of the bend.
 * @param slots - pads
 * @param firstIndex - first pad of the stop
 * @returns world position on the ground
 */
function signPosition(slots: readonly MapSlot[], firstIndex: number): THREE.Vector3 {
  const p = slots[firstIndex]!.pos;
  const side = p.x > 0 ? -1 : 1;
  return new THREE.Vector3(p.x + side * 1.6, 0, p.z + 0.9);
}

/**
 * One roadside prop per kind, merged so every copy of a kind is one instanced draw call.
 * @param kind - prop kind
 * @returns colored geometry, base at y = 0
 */
function buildProp(kind: MapPropKind): THREE.BufferGeometry {
  const b = new ModelBuilder();
  switch (kind) {
    case MAP_PROP.tree:
      b.add(cyl(0.07, 0.09, 0.5, 8), '#7A5638', { pos: [0, 0.25, 0] });
      b.add(sphere(0.42, 10, 8), '#4F9A48', { pos: [0, 0.75, 0] });
      b.add(sphere(0.28, 10, 8), '#6DB862', { pos: [0.15, 0.95, 0.1] });
      break;
    case MAP_PROP.umbrella:
      b.add(cyl(0.025, 0.025, 1.0, 6), '#F4F1E8', { pos: [0, 0.5, 0] });
      b.add(cyl(0.02, 0.55, 0.22, 8), '#E8432E', { pos: [0, 1.05, 0] });
      b.add(rbox(0.7, 0.06, 0.45, 0.02), '#4DC3D9', { pos: [0.35, 0.03, 0.2] });
      break;
    case MAP_PROP.lantern:
      b.add(cyl(0.03, 0.03, 1.2, 6), '#2B2B33', { pos: [0, 0.6, 0] });
      b.add(sphere(0.2, 10, 8), '#FF5A4E', { pos: [0, 1.15, 0], scale: [1, 1.25, 1] });
      b.add(cyl(0.12, 0.12, 0.05, 8), '#FFC857', { pos: [0, 1.42, 0] });
      break;
    case MAP_PROP.flag:
      b.add(cyl(0.025, 0.025, 1.3, 6), '#F4F1E8', { pos: [0, 0.65, 0] });
      b.add(rbox(0.45, 0.28, 0.02, 0.01), '#B57BFF', { pos: [0.23, 1.15, 0] });
      b.add(dome(0.06, 8), '#FFC857', { pos: [0, 1.3, 0] });
      break;
  }
  return b.build();
}

/**
 * The little food truck: painted body, white roof, side hatch with awning stripe, wheels.
 * Faces +z (its direction of travel once rotated to the road tangent).
 * @returns merged geometry, wheels on y = 0
 */
function buildTruck(): THREE.BufferGeometry {
  const t = ACTIVE_THEME;
  const b = new ModelBuilder();
  b.add(rbox(0.56, 0.34, 0.9, 0.07), t.body, { pos: [0, 0.31, -0.05] });
  b.add(rbox(0.52, 0.24, 0.28, 0.07), t.body, { pos: [0, 0.24, 0.5] });
  b.add(rbox(0.44, 0.12, 0.03, 0.02), COLOR.glass, { pos: [0, 0.3, 0.64] });
  b.add(rbox(0.58, 0.05, 0.92, 0.02), '#FFFFFF', { pos: [0, 0.5, -0.05] });
  for (const side of [-1, 1]) {
    b.add(rbox(0.02, 0.15, 0.5, 0.01), '#2B2B33', { pos: [side * 0.285, 0.33, -0.1] });
    b.add(rbox(0.06, 0.03, 0.56, 0.01), t.accent, { pos: [side * 0.3, 0.43, -0.1] });
    b.add(rbox(0.03, 0.04, 0.8, 0.01), t.trim, { pos: [side * 0.285, 0.18, -0.05] });
    for (const z of [-0.33, 0.42]) b.add(cyl(0.1, 0.1, 0.08, 10), COLOR.wheel, { pos: [side * 0.27, 0.1, z], rot: [0, 0, Math.PI / 2] });
  }
  return b.build();
}

/**
 * Pad: a chunky beveled disc. Drawn white and tinted per instance.
 * @returns pad geometry, base at y = 0
 */
function buildPad(): THREE.BufferGeometry {
  return new ModelBuilder()
    .add(cyl(PAD_RADIUS, PAD_RADIUS + 0.06, PAD_HEIGHT, 24), '#FFFFFF', { pos: [0, PAD_HEIGHT / 2, 0] })
    .add(cyl(PAD_RADIUS - 0.12, PAD_RADIUS - 0.12, 0.02, 24), '#F2F2F2', { pos: [0, PAD_HEIGHT + 0.01, 0] })
    .build();
}

/**
 * Padlock shown on locked pads, so "locked" is a shape, not only a grey color.
 * @returns lock geometry, base at y = 0
 */
function buildLock(): THREE.BufferGeometry {
  return new ModelBuilder()
    .add(rbox(0.3, 0.24, 0.12, 0.04), COLOR.lock, { pos: [0, 0.12, 0] })
    .add(ring(0.1, 0.03, 12), COLOR.lock, { pos: [0, 0.27, 0], rot: [Math.PI / 2, 0, 0] })
    .build();
}

/**
 * Five-point star, upright, tilted back toward the camera.
 * @returns star geometry centred on the origin
 */
function buildStar(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.16 : 0.07;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
  g.translate(0, 0, -0.02);
  g.rotateX(-0.5);
  return g;
}

const emojiCache = new Map<string, THREE.CanvasTexture>();
/**
 * Emoji drawn once into a texture for a sign sprite.
 * @param emoji - the character
 * @returns cached texture
 */
function emojiTexture(emoji: string): THREE.CanvasTexture {
  let tex = emojiCache.get(emoji);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '80px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, 64, 70);
    }
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    emojiCache.set(emoji, tex);
  }
  return tex;
}

const padMat = new THREE.MeshStandardMaterial({ roughness: 0.55 });
const starMat = new THREE.MeshStandardMaterial({ roughness: 0.4 });
const cloudMat = new THREE.MeshStandardMaterial({ color: COLOR.cloud, roughness: 1, flatShading: true });
const ringMat = new THREE.MeshBasicMaterial({ color: COLOR.ring, toneMapped: false });
const cloudGeometry = new THREE.IcosahedronGeometry(1, 1);
const ringGeometry = new THREE.TorusGeometry(PAD_RADIUS + 0.12, 0.06, 8, 32).rotateX(Math.PI / 2);
const tmpM = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpC = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Camera: follows the focus point, fits the road's width on any aspect, and turns vertical drags
 * into scrolling along the road (clamped to the first and last pad).
 * @param props.focus - shared focus
 * @param props.minZ - furthest point up the road
 * @param props.maxZ - start of the road
 */
function CameraRig({ focus, minZ, maxZ }: { focus: React.RefObject<Focus>; minZ: number; maxZ: number }) {
  const { camera, size, gl } = useThree();
  const dist = useMemo(() => {
    const aspect = size.width / size.height;
    return Math.max(MIN_CAMERA_DIST, VIEW_HALF_WIDTH / (Math.tan((FOV * Math.PI) / 360) * aspect));
  }, [size]);
  const shownZ = useRef(focus.current.z);

  useEffect(() => {
    const el = gl.domElement;
    let startY: number | null = null;
    let startZ = 0;
    // World units of road per screen pixel, so the ground tracks the finger.
    const perPx = (2 * dist * Math.tan((FOV * Math.PI) / 360)) / Math.sin(ELEVATION) / size.height;
    const down = (e: PointerEvent) => {
      startY = e.clientY;
      startZ = focus.current.z;
    };
    const move = (e: PointerEvent) => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) < DRAG_TAP_PX && !focus.current.manual) return;
      focus.current.manual = true;
      // Finger down pulls the world down, which moves the camera up the road (toward -z).
      focus.current.z = THREE.MathUtils.clamp(startZ - dy * perPx, minZ, maxZ);
    };
    const up = () => {
      startY = null;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', up);
    };
  }, [gl, dist, size, focus, minZ, maxZ]);

  useFrame((_, delta) => {
    // Ease toward the focus so following the truck and releasing a drag both feel soft.
    shownZ.current += (focus.current.z - shownZ.current) * Math.min(1, delta * 8);
    const z = shownZ.current;
    camera.position.set(0, Math.sin(ELEVATION) * dist, z + Math.cos(ELEVATION) * dist);
    camera.lookAt(0, 0, z);
  });
  return null;
}

/**
 * Pads (instanced), padlocks on locked pads, stars on open pads, and the gold ring on the
 * selected pad. Locked pads shake briefly when tapped.
 * @param props.slots - all pads
 * @param props.open - open level ids
 * @param props.progress - stars
 * @param props.selected - selected level id
 * @param props.onPad - tap on a pad
 * @param props.shakes - shake start times by slot index
 */
function Pads({
  slots,
  open,
  progress,
  selected,
  onPad,
  shakes,
}: {
  slots: readonly MapSlot[];
  open: ReadonlySet<string>;
  progress: Progress;
  selected: string;
  onPad: (slot: MapSlot) => void;
  shakes: React.RefObject<Map<number, number>>;
}) {
  const padGeometry = useMemo(buildPad, []);
  const lockGeometry = useMemo(buildLock, []);
  const starGeometry = useMemo(buildStar, []);
  const pads = useRef<THREE.InstancedMesh>(null);
  const locks = useRef<THREE.InstancedMesh>(null);
  const stars = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const reduced = usePrefersReducedMotion();
  const isOpen = (s: MapSlot): boolean => s.levelId !== null && open.has(s.levelId);

  useLayoutEffect(() => {
    const p = pads.current;
    const st = stars.current;
    if (!p || !st) return;
    slots.forEach((s, i) => {
      p.setColorAt(i, tmpC.set(isOpen(s) ? STOPS[s.stop]!.pad : COLOR.lockedPad));
      const earned = s.levelId ? (progress.levels[s.levelId]?.stars ?? 0) : 0;
      for (let k = 0; k < STARS_PER_PAD; k++) {
        const idx = i * STARS_PER_PAD + k;
        st.setColorAt(idx, tmpC.set(k < earned ? COLOR.starEarned : COLOR.starEmpty));
        if (!isOpen(s)) {
          st.setMatrixAt(idx, ZERO);
          continue;
        }
        // Earned stars stand full size; missing ones are small, so the count reads without color.
        const scale = k < earned ? 1 : 0.6;
        tmpV.set(s.pos.x + (k - 1) * 0.34, PAD_HEIGHT + 0.25 + (k === 1 ? 0.08 : 0), s.pos.z + 0.25);
        st.setMatrixAt(idx, tmpM.compose(tmpV, tmpQ.identity(), tmpS.setScalar(scale)));
      }
    });
    if (p.instanceColor) p.instanceColor.needsUpdate = true;
    if (st.instanceColor) st.instanceColor.needsUpdate = true;
    st.instanceMatrix.needsUpdate = true;
    // isOpen only reads `open`, which is listed here.
  }, [slots, open, progress]);

  useFrame(({ clock }) => {
    const p = pads.current;
    const l = locks.current;
    if (!p || !l) return;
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
      const locked = !isOpen(s);
      tmpV.set(s.pos.x + dx, 0, s.pos.z);
      p.setMatrixAt(i, tmpM.compose(tmpV, tmpQ.identity(), tmpS.set(bump, locked ? LOCKED_PAD_SCALE_Y : 1, bump)));
      if (locked) {
        tmpV.set(s.pos.x + dx, PAD_HEIGHT * LOCKED_PAD_SCALE_Y, s.pos.z);
        l.setMatrixAt(i, tmpM.compose(tmpV, tmpQ.identity(), tmpS.setScalar(bump)));
      } else l.setMatrixAt(i, ZERO);
    });
    p.instanceMatrix.needsUpdate = true;
    l.instanceMatrix.needsUpdate = true;
    const ringMesh = ringRef.current;
    const target = slots.find((s) => s.levelId === selected);
    if (ringMesh && target) {
      ringMesh.position.set(target.pos.x, PAD_HEIGHT + 0.03, target.pos.z);
      ringMesh.scale.setScalar(reduced ? 1 : 1 + 0.06 * Math.sin(now * 4));
    }
  });

  const tap = (e: ThreeEvent<MouseEvent>) => {
    // r3f reports how far the pointer travelled since pointerdown; a drag is not a tap.
    if (e.delta > DRAG_TAP_PX || e.instanceId === undefined) return;
    e.stopPropagation();
    const slot = slots[e.instanceId];
    if (slot) onPad(slot);
  };

  return (
    <>
      <instancedMesh ref={pads} args={[padGeometry, padMat, slots.length]} onClick={tap} frustumCulled={false} />
      <instancedMesh ref={locks} args={[lockGeometry, matteMat, slots.length]} raycast={() => null} frustumCulled={false} />
      <instancedMesh ref={stars} args={[starGeometry, starMat, slots.length * STARS_PER_PAD]} raycast={() => null} frustumCulled={false} />
      <mesh ref={ringRef} geometry={ringGeometry} material={ringMat} raycast={() => null} />
    </>
  );
}

/**
 * Clouds over every slot that is not open, plus the slot being revealed. The revealed slot's
 * puffs drift outward, rise and shrink away over REVEAL_SEC.
 * @param props.slots - all pads
 * @param props.covered - slot indexes under clouds
 * @param props.revealIndex - slot whose clouds blow away now, or -1
 * @param props.onRevealDone - called once when the reveal ends
 */
function Clouds({
  slots,
  covered,
  revealIndex,
  onRevealDone,
}: {
  slots: readonly MapSlot[];
  covered: readonly number[];
  revealIndex: number;
  onRevealDone?: () => void;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const revealStart = useRef<number | null>(null);
  const done = useRef(false);
  const count = covered.length * CLOUD_PUFFS.length;

  useEffect(() => {
    revealStart.current = null;
    done.current = false;
  }, [revealIndex]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const now = clock.elapsedTime;
    let p = 0;
    if (revealIndex >= 0 && !done.current) {
      revealStart.current ??= now;
      p = THREE.MathUtils.clamp((now - revealStart.current - REVEAL_DELAY_SEC) / REVEAL_SEC, 0, 1);
      if (p >= 1) {
        done.current = true;
        onRevealDone?.();
      }
    }
    covered.forEach((slotIndex, ci) => {
      const s = slots[slotIndex]!;
      const revealing = slotIndex === revealIndex;
      CLOUD_PUFFS.forEach(([x, y, z, r], k) => {
        const i = ci * CLOUD_PUFFS.length + k;
        if (revealing && done.current) {
          mesh.setMatrixAt(i, ZERO);
          return;
        }
        // Idle drift is a slow bob; off for reduced motion.
        const bob = reduced ? 0 : Math.sin(now * 0.8 + slotIndex * 1.3 + k) * 0.05;
        const q = revealing ? p : 0;
        const out = 1 + q * 3;
        tmpV.set(s.pos.x + x * out, y + bob + q * 1.2, s.pos.z + z * out);
        mesh.setMatrixAt(i, tmpM.compose(tmpV, tmpQ.identity(), tmpS.setScalar(r * (1 - q * q))));
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (count === 0) return null;
  return <instancedMesh ref={ref} args={[cloudGeometry, cloudMat, count]} raycast={() => null} frustumCulled={false} />;
}

/**
 * Roadside props for every stop, one instanced mesh per prop kind.
 * @param props.slots - all pads
 */
function Props({ slots }: { slots: readonly MapSlot[] }) {
  const byKind = useMemo(() => {
    const rnd = decoRandom(77);
    const out = new Map<MapPropKind, THREE.Matrix4[]>();
    let first = 0;
    STOPS.forEach((stop) => {
      const zTop = slots[first]!.pos.z + PAD_SPACING / 2;
      const zLen = stop.levels * PAD_SPACING;
      const list = out.get(stop.prop) ?? [];
      for (let i = 0; i < PROPS_PER_STOP; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (3.3 + rnd() * 3);
        const z = zTop - rnd() * zLen;
        const s = 0.8 + rnd() * 0.5;
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2), new THREE.Vector3(s, s, s)));
      }
      out.set(stop.prop, list);
      first += stop.levels;
    });
    return [...out.entries()].map(([kind, matrices]) => ({ kind, matrices, geometry: buildProp(kind) }));
  }, [slots]);
  return (
    <>
      {byKind.map(({ kind, matrices, geometry }) => (
        <PropKind key={kind} geometry={geometry} matrices={matrices} />
      ))}
    </>
  );
}

/**
 * All copies of one prop kind.
 * @param props.geometry - merged prop geometry
 * @param props.matrices - one transform per copy
 */
function PropKind({ geometry, matrices }: { geometry: THREE.BufferGeometry; matrices: THREE.Matrix4[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
  }, [matrices]);
  return <instancedMesh ref={ref} args={[geometry, matteMat, matrices.length]} raycast={() => null} frustumCulled={false} />;
}

/**
 * The truck: drives along the road toward the selected pad at a steady speed, facing the way it
 * goes; snaps there with reduced motion. Pulls the camera along unless the player is dragging.
 * @param props.curve - road
 * @param props.targetIndex - pad to reach
 * @param props.focus - shared camera focus
 * @param props.onArrive - reached the target pad
 */
function Truck({
  curve,
  targetIndex,
  focus,
  onArrive,
}: {
  curve: THREE.CatmullRomCurve3;
  targetIndex: number;
  focus: React.RefObject<Focus>;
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

  useFrame((_, delta) => {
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
    mesh.position.set(p.x, PAD_HEIGHT, p.z);
    if (moving || arrived.current === null) mesh.rotation.y = Math.atan2(tan.x, tan.z);
    if (!focus.current.manual) focus.current.z = p.z;
    if (t.current === goal && arrived.current !== targetIndex) {
      arrived.current = targetIndex;
      onArrive(targetIndex);
    }
  });
  return <mesh ref={ref} geometry={geometry} material={matteMat} scale={1.15} raycast={() => null} />;
}

/**
 * Emoji signs at the start of each stop.
 * @param props.slots - all pads
 */
function Signs({ slots }: { slots: readonly MapSlot[] }) {
  const signs = useMemo(() => {
    let first = 0;
    return STOPS.map((stop) => {
      const pos = signPosition(slots, first);
      first += stop.levels;
      return { emoji: stop.sign, pos };
    });
  }, [slots]);
  return (
    <>
      {signs.map((s) => (
        <sprite key={s.emoji} position={[s.pos.x, 1.35, s.pos.z]} scale={[0.9, 0.9, 1]} raycast={() => null}>
          <spriteMaterial map={emojiTexture(s.emoji)} toneMapped={false} />
        </sprite>
      ))}
    </>
  );
}

/**
 * The map scene.
 * @param props - see MapSceneProps
 */
export function MapScene({ progress, open, selected, onSelect, onArrive, revealLevelId = null, onRevealDone }: MapSceneProps) {
  const slots = useMemo(buildSlots, []);
  const curve = useMemo(() => buildRoad(slots), [slots]);
  const world = useMemo(() => buildWorld(slots, curve), [slots, curve]);
  const shakes = useRef(new Map<number, number>());
  const clock = useRef<THREE.Clock | null>(null);
  const targetIndex = Math.max(0, slots.findIndex((s) => s.levelId === selected));
  const focus = useRef<Focus>({ z: slots[targetIndex]!.pos.z, manual: false });
  const revealIndex = revealLevelId ? slots.findIndex((s) => s.levelId === revealLevelId) : -1;
  const covered = useMemo(
    () => slots.filter((s) => s.levelId === null || !open.has(s.levelId) || s.index === revealIndex).map((s) => s.index),
    [slots, open, revealIndex],
  );

  const onPad = (slot: MapSlot) => {
    if (slot.levelId !== null && open.has(slot.levelId) && slot.index !== revealIndex) {
      onSelect(slot.levelId);
      return;
    }
    shakes.current.set(slot.index, clock.current?.elapsedTime ?? 0);
  };

  return (
    <Canvas dpr={[1, 1.5]} camera={{ fov: FOV, near: 0.1, far: 80 }} style={{ touchAction: 'none' }} onCreated={(s) => (clock.current = s.clock)}>
      <color attach="background" args={[COLOR.sky]} />
      <fog attach="fog" args={[COLOR.sky, 18, 34]} />
      <hemisphereLight args={['#DDEBFF', '#7A8A6A', 1.2]} />
      <directionalLight position={[-4, 10, 6]} intensity={1.8} />
      <CameraRig focus={focus} minZ={slots[slots.length - 1]!.pos.z} maxZ={slots[0]!.pos.z} />
      <mesh geometry={world} material={matteMat} raycast={() => null} />
      <Props slots={slots} />
      <Signs slots={slots} />
      <Pads slots={slots} open={open} progress={progress} selected={selected} onPad={onPad} shakes={shakes} />
      <Truck curve={curve} targetIndex={targetIndex} focus={focus} onArrive={(i) => slots[i]?.levelId && onArrive?.(slots[i]!.levelId!)} />
      <Clouds slots={slots} covered={covered} revealIndex={revealIndex} onRevealDone={onRevealDone} />
    </Canvas>
  );
}
