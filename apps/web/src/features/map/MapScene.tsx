import { Canvas, useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import '../../rendering/threeConsole';
import { useMemo, useRef } from 'react';
import type * as THREE from 'three';
import type { Progress } from '../../storage/progress';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { LEVEL_ORDER } from '@loco/shared';
import { PeopleLayer } from './PeopleLayer';
import { Birds, Clouds, SuggestionPins, Tokens, Truck } from './mapActors';
import type { PadSuggestion, RevealState } from './mapActors';
import { CameraRig, DRAG_TAP_PX, FOV } from './mapCamera';
import type { Focus } from './mapCamera';
import { GROUND_MARGIN, SLOT_COUNT, WATER_Y, buildRoad, buildSlots, heightAt, padT } from './mapLayout';
import type { MapSlot } from './mapLayout';
import { GROUND, mapGlowMat, groundMat, mapTime, propMat, roadMat, waterMat, waterTexture } from './mapMaterials';
import { SUN_OFFSET, shadowMesh } from './mapShadows';
import { MAX_TAP_DISTANCE, SAMPLES_PER_PAD, nearestRoadPosition, padOf, reachableCount, resolveTap } from './roadPath';
import type { MapTarget, Point2 } from './roadPath';
import { buildProps } from './props';
import { buildSea } from './sea';
import { buildCoast, buildRoad as buildRoadMesh } from './terrain';

/**
 * The 3D road-trip map: a Tel Aviv coast in four stretches (White City, beach, market, old
 * port) joined by one road, level
 * tokens along it, a food truck that drives between them and cloud banks over locked levels.
 * Display only: which levels are open comes in as props, and taps are reported up.
 */

// --- Tunables (presentation only) ---------------------------------------------------------
const SKY = '#BFE0EA';
/** Cool back light from over the sea, to lift roof edges off the ground. */
const RIM = { color: '#9CC4FF', intensity: 0.7, position: [7, 5, -8] as [number, number, number] };

/** Dev-only probe, like rendering/DevHooks: draw calls and triangles of the last frame. */
interface MapDebug {
  renderInfo: () => { calls: number; triangles: number };
}
declare global {
  interface Window {
    __locoMap?: MapDebug;
  }
}

/** What the map tells its owner. */
export interface MapSceneProps {
  progress: Progress;
  /** Open level ids. */
  open: ReadonlySet<string>;
  /** Where the truck should be: a pad or a spot on the road (it drives there when this changes). */
  target: MapTarget;
  /**
   * What a tap does. 'drive': taps on open pads and on the road send the truck there. 'suggest':
   * the truck is not ours to move (a party guest); taps on open pads suggest that level instead.
   */
  mode?: 'drive' | 'suggest';
  /** The player asked the truck to go here (mode 'drive'). */
  onGo: (target: MapTarget) => void;
  /** The player tapped an open pad (mode 'suggest'). */
  onSuggest?: (levelId: string) => void;
  /** A tap landed on a locked pad or beyond the open road (for a buzz). */
  onDenied?: () => void;
  /** Suggestion pins to draw over pads. */
  suggestions?: readonly PadSuggestion[];
  /** The truck reached its position (or started on it). */
  onArrive?: (at: number) => void;
  /** Level whose clouds should blow away now (just unlocked). */
  revealLevelId?: string | null;
  /** The reveal animation finished. */
  onRevealDone?: () => void;
}

/**
 * Sea, coast, road and props: the static city (about a dozen draw calls), plus the little
 * animations that live in shaders (swaying palms, bobbing boats) and the drifting ripples.
 * @param props.slots - pads
 * @param props.curve - road curve
 * @param props.liveAt - the truck's live position in pad units, for the street people to give way to
 */
function World({ slots, curve, liveAt }: { slots: readonly MapSlot[]; curve: THREE.CatmullRomCurve3; liveAt: React.RefObject<number> }) {
  const reduced = usePrefersReducedMotion();
  const built = useMemo(
    () => ({ sea: buildSea(), coast: buildCoast(slots), road: buildRoadMesh(slots, curve), regions: buildProps(slots, curve) }),
    [slots, curve],
  );
  const seaTaken = useMemo(() => built.regions.flatMap((r) => r.seaTaken), [built]);
  const shadows = useMemo(() => shadowMesh(built.regions.flatMap((r) => r.shadows)), [built]);

  useFrame((_, delta) => {
    // One clock drives every shader animation; frozen under reduced motion.
    if (!reduced) {
      mapTime.value += delta;
      if (waterTexture) {
        waterTexture.offset.x += delta * 0.008;
        waterTexture.offset.y += delta * 0.012;
      }
    }
  });

  return (
    <>
      <mesh geometry={built.sea} position={[0, WATER_Y, -14]} material={waterMat} raycast={() => null} />
      <mesh geometry={built.coast.sand} material={groundMat(GROUND.sand)} raycast={() => null} />
      <mesh geometry={built.coast.paving} material={groundMat(GROUND.paving)} raycast={() => null} />
      <mesh geometry={built.road} material={roadMat} raycast={() => null} />
      <primitive object={shadows} />
      {built.regions.map((r, i) => (
        <group key={i}>
          <mesh geometry={r.solid} material={propMat} raycast={() => null} />
          <mesh geometry={r.glow} material={mapGlowMat} raycast={() => null} />
        </group>
      ))}
      <PeopleLayer slots={slots} curve={curve} seaTaken={seaTaken} liveAt={liveAt} />
    </>
  );
}

/**
 * The map scene.
 * @param props - see MapSceneProps
 */
export function MapScene({ progress, open, target, mode = 'drive', onGo, onSuggest, onDenied, suggestions = [], onArrive, revealLevelId = null, onRevealDone }: MapSceneProps) {
  const slots = useMemo(buildSlots, []);
  const curve = useMemo(() => buildRoad(slots), [slots]);
  const shakes = useRef(new Map<number, number>());
  /** The truck's live position in pad units. */
  const liveAt = useRef(target.at);
  const reveal = useRef<RevealState>({ index: -1, p: 0, done: false });
  const clock = useRef<THREE.Clock | null>(null);
  const light = useRef<THREE.DirectionalLight>(null);
  const focus = useRef<Focus>({ z: curve.getPoint(padT(target.at)).z, manual: false });
  const revealIndex = revealLevelId ? slots.findIndex((s) => s.levelId === revealLevelId) : -1;
  const covered = useMemo(
    () => slots.filter((s) => s.levelId === null || !open.has(s.levelId) || s.index === revealIndex).map((s) => s.index),
    [slots, open, revealIndex],
  );

  const reachable = useMemo(() => reachableCount(LEVEL_ORDER, open), [open]);
  /** Road points at evenly spaced positions, for turning a ground tap into a road position. */
  const samples = useMemo(() => {
    const out: Point2[] = [];
    const n = (SLOT_COUNT - 1) * SAMPLES_PER_PAD;
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      out.push({ x: p.x, z: p.z });
    }
    return out;
  }, [curve]);

  /** Locked: shake that pad's lock and let the owner buzz. */
  const deny = (slot: number): void => {
    shakes.current.set(slot, clock.current?.elapsedTime ?? 0);
    onDenied?.();
  };

  const onPad = (slot: MapSlot) => {
    if (slot.levelId !== null && open.has(slot.levelId) && slot.index !== revealIndex) {
      if (mode === 'suggest') onSuggest?.(slot.levelId);
      else onGo({ at: slot.index, levelId: slot.levelId });
      return;
    }
    deny(slot.index);
  };

  /** A tap on bare ground: drive to the nearest spot of the road if it is close enough and open. */
  const onGround = (e: ThreeEvent<MouseEvent>) => {
    // r3f reports how far the pointer travelled since pointerdown; a drag is not a tap.
    if (e.delta > DRAG_TAP_PX || mode !== 'drive' || revealIndex >= 0) return;
    const hit = nearestRoadPosition(samples, SAMPLES_PER_PAD, { x: e.point.x, z: e.point.z });
    if (!hit || hit.distance > MAX_TAP_DISTANCE) return;
    const outcome = resolveTap(hit.at, LEVEL_ORDER, reachable, SLOT_COUNT);
    if (outcome.kind === 'locked') deny(outcome.slot);
    else onGo(outcome.target);
  };

  const parkedLevel = padOf(target);
  const groundDepth = slots[0]!.pos.z - slots[slots.length - 1]!.pos.z + 2 * GROUND_MARGIN;

  return (
    <div className="absolute inset-0">
      <Canvas
        flat
        dpr={[1, 1.5]}
        camera={{ fov: FOV, near: 0.1, far: 90 }}
        style={{ touchAction: 'none' }}
        onCreated={(s) => {
          clock.current = s.clock;
          if (import.meta.env.DEV) window.__locoMap = { renderInfo: () => ({ calls: s.gl.info.render.calls, triangles: s.gl.info.render.triangles }) };
        }}
      >
        <color attach="background" args={[SKY]} />
        <fog attach="fog" args={[SKY, 20, 44]} />
        {/* Sky fill with sand bounce and one low warm sun: Mediterranean late afternoon. */}
        <hemisphereLight args={['#DDEFFF', '#B59470', 1.45]} />
        <directionalLight ref={light} color="#FFE0B5" intensity={2.3} position={SUN_OFFSET} />
        <directionalLight color={RIM.color} intensity={RIM.intensity} position={RIM.position} />
        <CameraRig focus={focus} minZ={slots[slots.length - 1]!.pos.z} maxZ={slots[0]!.pos.z} light={light} />
        <World slots={slots} curve={curve} liveAt={liveAt} />
        <Clouds slots={slots} covered={covered} revealIndex={revealIndex} reveal={reveal} shakes={shakes} onRevealDone={onRevealDone} />
        {/* Invisible ground that catches taps on the road and the verges (pads and props sit above it). */}
        <mesh position={[0, 0.05, slots[0]!.pos.z - groundDepth / 2 + GROUND_MARGIN]} rotation-x={-Math.PI / 2} visible={false} onClick={onGround}>
          <planeGeometry args={[40, groundDepth]} />
        </mesh>
        <Tokens slots={slots} open={open} progress={progress} selected={parkedLevel} onPad={onPad} shakes={shakes} reveal={reveal} />
        <SuggestionPins slots={slots} suggestions={suggestions} />
        <Truck curve={curve} at={target.at} liveAt={liveAt} focus={focus} lift={(z) => heightAt(slots, z)} onArrive={(at) => onArrive?.(at)} />
        <Birds focus={focus} />
      </Canvas>
      {/* A soft vignette pulls the eye to the road and calms the corners. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0) 58%, rgba(29,43,79,0.24) 100%)' }}
      />
    </div>
  );
}
