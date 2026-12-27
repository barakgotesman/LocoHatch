import { Canvas, useFrame } from '@react-three/fiber';
import '../../rendering/threeConsole';
import { useMemo, useRef } from 'react';
import type * as THREE from 'three';
import type { Progress } from '../../storage/progress';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { Birds, Clouds, Tokens, Truck } from './mapActors';
import type { RevealState } from './mapActors';
import { CameraRig, FOV } from './mapCamera';
import type { Focus } from './mapCamera';
import { WATER_Y, buildRoad, buildSlots, heightAt } from './mapLayout';
import type { MapSlot } from './mapLayout';
import { GROUND, glowMat, groundMat, mapTime, propMat, roadMat, waterMat, waterTexture } from './mapMaterials';
import { SUN_OFFSET, shadowMesh } from './mapShadows';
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

/**
 * Sea, coast, road and props: the static city (about a dozen draw calls), plus the little
 * animations that live in shaders (swaying palms, bobbing boats) and the drifting ripples.
 * @param props.slots - pads
 * @param props.curve - road curve
 */
function World({ slots, curve }: { slots: readonly MapSlot[]; curve: THREE.CatmullRomCurve3 }) {
  const reduced = usePrefersReducedMotion();
  const built = useMemo(
    () => ({ sea: buildSea(), coast: buildCoast(slots), road: buildRoadMesh(slots, curve), regions: buildProps(slots, curve) }),
    [slots, curve],
  );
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
          <mesh geometry={r.glow} material={glowMat} raycast={() => null} />
        </group>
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
  const shakes = useRef(new Map<number, number>());
  const reveal = useRef<RevealState>({ index: -1, p: 0, done: false });
  const clock = useRef<THREE.Clock | null>(null);
  const light = useRef<THREE.DirectionalLight>(null);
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
        <World slots={slots} curve={curve} />
        <Clouds slots={slots} covered={covered} revealIndex={revealIndex} reveal={reveal} shakes={shakes} onRevealDone={onRevealDone} />
        <Tokens slots={slots} open={open} progress={progress} selected={selected} onPad={onPad} shakes={shakes} reveal={reveal} />
        <Truck curve={curve} targetIndex={targetIndex} focus={focus} lift={(z) => heightAt(slots, z)} onArrive={(i) => slots[i]?.levelId && onArrive?.(slots[i]!.levelId!)} />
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
