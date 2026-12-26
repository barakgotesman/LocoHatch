import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Progress } from '../../storage/progress';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { Birds, Clouds, Tokens, Truck } from './mapActors';
import type { RevealState } from './mapActors';
import { CameraRig, FOV } from './mapCamera';
import type { Focus } from './mapCamera';
import { STOPS, WATER_Y, buildRoad, buildSlots, heightAt } from './mapLayout';
import type { MapSlot } from './mapLayout';
import { glowMat, groundMat, haloMat, mapTime, propMat, roadMat, signAtlas, waterMat, waterTexture } from './mapMaterials';
import { FERRIS_X, buildFerris, buildProps, festivalFerrisZ } from './props';
import { buildIslands, buildRoad as buildRoadMesh } from './terrain';

/**
 * The 3D road-trip map: a toy diorama of four island regions joined by a golden road, level
 * tokens along it, a food truck that drives between them and cloud banks over locked levels.
 * Display only: which levels are open comes in as props, and taps are reported up.
 */

// --- Tunables (presentation only) ---------------------------------------------------------
const SKY = '#8FD6F2';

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
 * Terrain, road, props and the Ferris wheel: the static diorama (a dozen draw calls), plus the
 * water and the little animations that live in shaders (sway, bobbing) or in one mesh (wheel).
 * @param props.slots - pads
 * @param props.curve - road curve
 */
function World({ slots, curve }: { slots: readonly MapSlot[]; curve: THREE.CatmullRomCurve3 }) {
  const reduced = usePrefersReducedMotion();
  const built = useMemo(() => {
    const islands = buildIslands(slots);
    const road = buildRoadMesh(slots, curve);
    const props = buildProps(slots, curve, islands);
    const ferris = buildFerris();
    const signMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, map: signAtlas(STOPS.map((s) => s.sign)) });
    return { islands, road, props, ferris, signMat };
  }, [slots, curve]);
  const wheel = useRef<THREE.Mesh>(null);
  const ferrisY = STOPS[3]!.height;

  useFrame((_, delta) => {
    // One clock drives every shader animation; frozen under reduced motion.
    if (!reduced) {
      mapTime.value += delta;
      if (waterTexture) {
        waterTexture.offset.x += delta * 0.012;
        waterTexture.offset.y += delta * 0.006;
      }
      if (wheel.current) wheel.current.rotation.z -= delta * 0.18;
    }
  });

  return (
    <>
      {/* Sea: one big plane under everything, ripples scroll across it. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER_Y, -14]} material={waterMat} raycast={() => null}>
        <planeGeometry args={[40, 90]} />
      </mesh>
      {built.islands.map((isl) => (
        <mesh key={isl.stop} geometry={isl.geometry} material={groundMat(STOPS[isl.stop]!.ground)} raycast={() => null} />
      ))}
      <mesh geometry={built.road} material={roadMat} raycast={() => null} />
      {built.props.regions.map((r, i) => (
        <group key={i}>
          <mesh geometry={r.solid} material={propMat} raycast={() => null} />
          <mesh geometry={r.glow} material={glowMat} raycast={() => null} />
          <mesh geometry={r.halo} material={haloMat} raycast={() => null} renderOrder={3} />
        </group>
      ))}
      <mesh geometry={built.props.signs} material={built.signMat} raycast={() => null} />
      <group position={[FERRIS_X, ferrisY, festivalFerrisZ(slots)]} scale={1.1}>
        <mesh geometry={built.ferris.stand} material={propMat} raycast={() => null} />
        <mesh ref={wheel} geometry={built.ferris.wheel} material={propMat} position={[0, built.ferris.hub, 0]} raycast={() => null} />
      </group>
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
        {/* Cool violet fill from below-sky and one warm key: shadows read tinted, never grey. */}
        <hemisphereLight args={['#E4F3FF', '#9A7BD8', 1.9]} />
        <directionalLight ref={light} color="#FFE3B0" intensity={2.3} position={[-5, 12, 6]} />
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
        style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0) 55%, rgba(60,30,110,0.28) 100%)' }}
      />
    </div>
  );
}
