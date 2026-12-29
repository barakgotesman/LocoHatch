import { Canvas, useFrame, useThree } from '@react-three/fiber';
import './threeConsole';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getLevelEnv, isMachineKind, isWalkable, riderMover } from '@loco/shared';
import type { LevelDef, StationDef } from '@loco/shared';
import type { GameHost } from '../features/play/host';
import { useHud } from '../features/play/hudStore';
import { haptic, tapFeedback } from '../services/feedback';
import { SEAT_JACKET } from './jackets';
import { ACTIVE_THEME as THEME } from './theme';
import { AnimationLayer, CUSTOMER_Z } from './animations/AnimationLayer';
import { HeldItem, StationItem, arrivalOffset, useChefMotion } from './animations/attach';
import { CAMERA_FIT, fitCamera } from './cameraFit';
import { DevHooks } from './DevHooks';
import { LevelEnvironment } from './env/LevelEnvironment';
import { levelTheme } from './env/levelTheme';
import { FireEffects, HeatGlow, LightPools, PeopleShadows, Sizzle } from './effects';
import { STATION, THING, isHeatStation } from './ids';
import { matteMat } from './materials';
import { AfkBubble } from './AfkBubble';
import { ChefRig } from './ChefRig';
import { customerGeometry } from './models/characters';
import { AllCrateContents } from './models/food';
import { Lighting } from './models/lighting';
import { PostFx } from './postfx';
import { StationModels, stationTop } from './models/stations';
import { MoversLayer, moverRenderPos } from './models/movers';
import { TruckDressing } from './models/truck';
import { usePrefersReducedMotion } from './motion';
import { BLOOM_NIGHT_GAIN, QUALITY, deviceQuality } from './quality';
import { READ_SCALE } from './sizes';
import { pickStationNearTap } from './tapPick';
import { ChopBar, CookBar, IngredientMesh, WashBar, WorkBar } from './Things';

const HOLD_MS = 450;
/**
 * Pixel ratio range. Capped at 1.5: the soft diorama look survives it, and it shades ~45% fewer
 * pixels than 2x on high-density phones, which is the difference between 60 and 30 fps on
 * mid-range GPUs.
 */
const MAX_DPR: [number, number] = [1, 1.5];
/** Jacket color per chef, so each player is distinct (and not by color alone: index = spawn). */
const CHEF_COLORS = ['#E8432E', '#2BA84A', '#7B4FD6', '#F28C28'];
/** Customer coats and hair, cycled by ticket id so the queue looks varied. */
const CUSTOMER_COATS = ['#8E7DBE', '#E07A5F', '#81B29A', '#F2CC8F', '#6D9DC5'];
const CUSTOMER_HAIR = ['#3B2A20', '#C98B4E', '#1E1E24', '#8A4B2A'];
/** Two floor taps on the same tile within this window make a dash. */
const DOUBLE_TAP_MS = 320;

/**
 * Fit the whole truck on any portrait or landscape screen, looking down at a diorama angle.
 * The numbers live in `cameraFit.ts` (CAMERA_FIT).
 * @param props.level - level whose grid must fit
 */
function CameraRig({ level }: { level: LevelDef }) {
  const { camera, size } = useThree();
  const reduced = usePrefersReducedMotion();
  const base = useRef<THREE.Vector3 | null>(null);
  useEffect(() => {
    const pose = fitCamera(level.cols, level.rows, size.width / size.height, size.height);
    camera.position.set(...pose.position);
    camera.lookAt(...pose.target);
    // Slide the image up so the truck is centred in the band between the HUD plates.
    if ('setViewOffset' in camera) (camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, 0, pose.viewShiftPx, size.width, size.height);
    camera.updateProjectionMatrix();
    base.current = camera.position.clone();
  }, [camera, size, level]);
  // The truck telegraph: the whole view leans a little towards the coming turn and rocks, so the
  // warning is felt as well as heard. Skipped under reduced motion (the HUD cue carries it alone).
  useFrame(({ clock }) => {
    const b = base.current;
    const dir = useHud.getState().truckLean;
    if (!b || (!dir && camera.position.x === b.x && camera.position.z === b.z) || reduced) return;
    const lean = dir ? 0.35 + Math.sin(clock.elapsedTime * 7) * 0.12 : 0;
    camera.position.x = b.x + (dir === 'right' ? lean : dir === 'left' ? -lean : 0);
    camera.position.z = b.z + (dir === 'down' ? lean : dir === 'up' ? -lean : 0);
  });
  return null;
}

/**
 * Drives the host from the render loop so game time and drawing share one clock.
 * @param props.host - the running game
 */
function Clock({ host }: { host: GameHost }) {
  useFrame((_, delta) => host.update(delta * 1000));
  return null;
}

/**
 * Long-press on your chef clears the action queue. Done with native pointer events and a
 * screen-space distance check, because the chef itself must not intercept taps that are
 * meant for the station standing behind it.
 * @param props.host - running game
 * @param props.id - chef index
 */
function ChefLongPress({ host, id }: { host: GameHost; id: number }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cancel = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const down = (e: PointerEvent) => {
      cancel();
      const p = host.chefPos(id);
      const v = new THREE.Vector3(p.x, 0.6, p.y).project(camera);
      const rect = el.getBoundingClientRect();
      const cx = rect.left + ((v.x + 1) / 2) * rect.width;
      const cy = rect.top + ((1 - v.y) / 2) * rect.height;
      if (Math.hypot(e.clientX - cx, e.clientY - cy) > 48) return;
      timer = setTimeout(() => {
        host.send({ type: 'clearQueue', chef: id });
        haptic(20);
      }, HOLD_MS);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', cancel);
    return () => {
      cancel();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', cancel);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('pointerleave', cancel);
    };
  }, [camera, gl, host, id]);
  return null;
}

// Invisible hit box shared by every station: invisible materials are skipped by the renderer
// (no draw call, no shadow) but still raycast, so taps keep working while the visible model is
// drawn instanced by StationModels.
const hitGeometry = new THREE.BoxGeometry(0.94, 1, 0.94);
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });

/**
 * A station's tap target and whatever sits on it. Taps are captured here, so tapping a tall
 * block counts as tapping that station even though its top is drawn over neighbouring floor.
 * The station body itself is drawn by StationModels.
 * @param props.def - static station data
 * @param props.host - running game
 * @param props.onTap - called with the station when tapped
 */
function Station({ def, host, onTap }: { def: StationDef; host: GameHost; onTap: (def: StationDef) => void }) {
  const st = host.state.stations[def.id];
  const height = stationTop(def.kind);
  // A station on a rail follows its cart (position from the tick, never stored); others stay put.
  const mover = riderMover(host.level, def.id);
  const reduced = usePrefersReducedMotion();
  const group = useRef<THREE.Group>(null);
  const tmp = useMemo(() => ({ x: def.pos.x, z: def.pos.y }), [def]);
  useFrame(() => {
    if (mover && group.current) group.current.position.set(moverRenderPos(host, mover, !reduced, tmp).x, 0, tmp.z);
  });
  return (
    <group ref={group} position={[def.pos.x, 0, def.pos.y]}>
      <mesh
        geometry={hitGeometry}
        material={hitMaterial}
        position={[0, height / 2, 0]}
        scale={[1, height, 1]}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onTap(def);
        }}
      />
      <group position={[0, height + 0.03, 0]} scale={READ_SCALE.stationItem} raycast={() => null}>
        {st?.thing && <StationItem host={host} def={def} thing={st.thing} />}
      </group>
      {isHeatStation(def.kind) && st?.thing?.kind === THING.ingredient && (
        <CookBar itemId={st.thing.item.id} ticks={st.progressTicks} />
      )}
      {isMachineKind(def.kind) && st && !st.thing && st.inputs && st.inputs.length > 0 && (
        <>
          {/* Loaded ingredients sit small on the machine so a half-loaded blender or tap can be read. */}
          <group position={[0, stationTop(def.kind) + 0.03, 0.26]} scale={0.55} raycast={() => null}>
            {st.inputs.map((item, i) => (
              <group key={i} position={[(i - (st.inputs!.length - 1) / 2) * 0.4, 0, 0]}>
                <IngredientMesh item={item} y={0} />
              </group>
            ))}
          </group>
          <WorkBar kind={def.kind} inputs={st.inputs} ticks={st.progressTicks} />
        </>
      )}
      {def.kind === STATION.sink && st && st.progressTicks > 0 && <WashBar ticks={st.progressTicks} />}
      {def.kind === STATION.board && st?.thing?.kind === THING.ingredient && !st.thing.item.chopped && (
        <ChopBar itemId={st.thing.item.id} ticks={st.progressTicks} />
      )}
    </group>
  );
}

/**
 * All stations. Re-renders on each engine tick (20 Hz) so food and cook bars stay current.
 * @param props.host - running game
 * @param props.onTap - tap handler
 */
function Stations({ host, onTap }: { host: GameHost; onTap: (def: StationDef) => void }) {
  useHud((s) => s.tick);
  const crates = useMemo(() => host.level.stations.filter((def) => def.kind === STATION.crate), [host.level]);
  return (
    <>
      <AllCrateContents crates={crates} top={stationTop(STATION.crate)} />
      {host.level.stations.map((def) => (
        <Station key={def.id} def={def} host={host} onTap={onTap} />
      ))}
    </>
  );
}

/**
 * The player's chef: movement and body motion (see animations), held item, queue dots.
 * @param props.host - running game
 * @param props.id - chef index
 */
function Chef({ host, id }: { host: GameHost; id: number }) {
  useHud((s) => s.tick);
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const carry = useRef<THREE.Group>(null);
  const chef = host.state.chefs[id];
  const look = host.looks?.[id];
  const rig = { head: useRef<THREE.Group>(null), eyes: useRef<THREE.Mesh>(null), app: useRef<THREE.Group>(null) };
  // Big teams and weak phones share one mesh between head and appendage: fewer draw calls (see ChefRig).
  const lowEnd = deviceQuality() === 'low';
  const lite = lowEnd || host.state.chefs.length > 2;
  useChefMotion(host, id, group, body, carry, rig, look?.skin ?? 'classic', lowEnd);

  if (!chef) return null;
  return (
    <group ref={group}>
      {/* Slightly oversized so the chef reads on a phone (READ_SCALE). */}
      <group scale={READ_SCALE.chef}>
        {/* The body ignores pointers: a chef standing in front of a station must not swallow its taps. */}
        <group ref={body} raycast={() => null}>
          <ChefRig skin={look?.skin ?? 'classic'} hat={look?.hat ?? 'white'} jacket={look ? SEAT_JACKET[look.color] : CHEF_COLORS[id % CHEF_COLORS.length]!} lite={lite} handles={rig} />
        </group>
        {chef.held && (
          <group ref={carry} position={[0, 1.6, 0]} scale={READ_SCALE.held} raycast={() => null}>
            <HeldItem host={host} chefId={id} thing={chef.held} />
          </group>
        )}
      </group>
      {/* In co-op, a ring under your own chef (a shape cue, not only colour) shows which one you drive. */}
      {id === host.seat && host.state.chefs.length > 1 && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[0.36, 0.46, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
      {host.afk && <AfkBubble host={host} id={id} />}
      {chef.queue.map((_, i) => (
        <mesh key={i} position={[(i - (chef.queue.length - 1) / 2) * 0.22, 2.3, 0]}>
          <sphereGeometry args={[0.09, 10, 10]} />
          <meshBasicMaterial color={THEME.trim} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Customers lined up outside the hatch, one per open ticket, so waiting has a face.
 * @param props.host - running game (for arrivals and hatch positions)
 */
function Customers({ host }: { host: GameHost }) {
  const tickets = useHud((s) => s.tickets);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const reduced = usePrefersReducedMotion();
  useFrame(({ clock }) => {
    // Idle shifting in line; held still for players who prefer reduced motion.
    refs.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = reduced ? 0 : Math.abs(Math.sin(clock.elapsedTime * 2 + i * 1.7)) * 0.04;
      const ticket = tickets[i];
      if (ticket) g.position.z = arrivalOffset(host, ticket.id, reduced);
    });
  });
  return (
    <>
      {tickets.map((t, i) => (
        <group key={t.id} position={[slotX(host.level, i), 0, CUSTOMER_Z]}>
          <group ref={(el) => (refs.current[i] = el)}>
            <mesh geometry={customerModel(t.id)} material={matteMat} castShadow raycast={() => null} />
          </group>
        </group>
      ))}
    </>
  );
}

/**
 * The model of the customer who placed a ticket.
 * @param ticketId - its order
 * @returns the shared geometry
 */
function customerModel(ticketId: number) {
  return customerGeometry(CUSTOMER_COATS[ticketId % CUSTOMER_COATS.length]!, CUSTOMER_HAIR[ticketId % CUSTOMER_HAIR.length]!);
}

/**
 * Where a place in the queue is: one per hatch tile.
 * @param level - level layout
 * @param slot - ticket index
 * @returns x in tiles
 */
function slotX(level: LevelDef, slot: number): number {
  const xs = level.stations.filter((s) => s.kind === STATION.hatch).map((s) => s.pos.x);
  return xs[slot % xs.length] ?? 3;
}

/**
 * Expanding ring that appears the instant the player taps, hiding any network or tick delay.
 * @param props.x - tile x
 * @param props.z - tile y
 * @param props.onDone - called when the animation ends
 */
function Marker({ x, z, onDone }: { x: number; z: number; onDone: () => void }) {
  const mesh = useRef<THREE.Mesh>(null);
  const born = useRef<number | null>(null);
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime;
    const t = (clock.elapsedTime - born.current) / 0.4;
    if (t >= 1) return onDone();
    if (!mesh.current) return;
    mesh.current.scale.setScalar(0.5 + t * 0.7);
    (mesh.current.material as THREE.MeshBasicMaterial).opacity = 1 - t;
  });
  return (
    <mesh ref={mesh} position={[x, 0.02, z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <ringGeometry args={[0.32, 0.42, 28]} />
      <meshBasicMaterial color={THEME.trim} transparent depthWrite={false} />
    </mesh>
  );
}

/**
 * Project every station's box to the screen and ask the picking rule whether a floor tap was
 * really meant for one of them.
 * @param level - level layout
 * @param e - the floor pointer event (carries the camera and the native pixel position)
 * @returns the station to treat as tapped, or null for a plain walk
 */
function stationNearTap(level: LevelDef, e: ThreeEvent<PointerEvent>): StationDef | null {
  const canvas = e.nativeEvent.target as HTMLElement | null;
  if (!canvas?.getBoundingClientRect) return null;
  const rect = canvas.getBoundingClientRect();
  const v = new THREE.Vector3();
  // A cart on rails moves, so its fixed home tile would be a false target; its own hit box catches taps.
  const targets = level.stations.filter((def) => !riderMover(level, def.id)).map((def) => {
    const height = stationTop(def.kind);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const dx of [-0.47, 0.47]) {
      for (const dy of [0, height]) {
        for (const dz of [-0.47, 0.47]) {
          v.set(def.pos.x + dx, dy, def.pos.y + dz).project(e.camera);
          const sx = rect.left + ((v.x + 1) / 2) * rect.width;
          const sy = rect.top + ((1 - v.y) / 2) * rect.height;
          minX = Math.min(minX, sx);
          maxX = Math.max(maxX, sx);
          minY = Math.min(minY, sy);
          maxY = Math.max(maxY, sy);
        }
      }
    }
    return { id: def.id, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
  });
  const id = pickStationNearTap({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }, targets);
  return id ? (level.stations.find((d) => d.id === id) ?? null) : null;
}

/**
 * The 3D game view. Renders engine state and turns pointer taps into intents; holds no rules.
 * @param props.host - the running game
 */
export function GameScene({ host }: { host: GameHost }) {
  const level = host.level;
  const [markers, setMarkers] = useState<{ id: number; x: number; z: number }[]>([]);
  const nextId = useRef(0);
  const lastFloorTap = useRef<{ x: number; y: number; at: number } | null>(null);

  const quality = QUALITY[deviceQuality()];
  // Each level has its own sky, light and street (data in content/envs.ts); the kitchen stays shared.
  const env = getLevelEnv(level.id);
  const theme = levelTheme(env);

  const addMarker = useCallback((x: number, z: number) => {
    const id = nextId.current++;
    setMarkers((m) => [...m.slice(-3), { id, x, z }]);
  }, []);

  const onStation = useCallback(
    (def: StationDef) => {
      if (!host.running) return;
      tapFeedback();
      addMarker(def.pos.x, def.pos.y);
      host.send({ type: 'tapStation', chef: host.seat, stationId: def.id });
    },
    [host, addMarker],
  );

  const onFloor = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (!host.running) return;
      // A tap on bare floor right beside a station counts as a tap on that station (tapPick.ts).
      const near = stationNearTap(level, e);
      if (near) return onStation(near);
      const to = { x: Math.round(e.point.x), y: Math.round(e.point.z) };
      if (!isWalkable(level, to)) return;
      tapFeedback();
      addMarker(to.x, to.y);
      const last = lastFloorTap.current;
      const now = e.timeStamp;
      // The first tap already queued a walk; the second turns it into a dash (the engine upgrades it).
      if (last && last.x === to.x && last.y === to.y && now - last.at < DOUBLE_TAP_MS) {
        lastFloorTap.current = null;
        haptic(12);
        host.send({ type: 'dash', chef: host.seat, to });
        return;
      }
      lastFloorTap.current = { x: to.x, y: to.y, at: now };
      host.send({ type: 'tapFloor', chef: host.seat, to });
    },
    [host, level, addMarker, onStation],
  );

  return (
    <Canvas flat shadows="percentage" dpr={MAX_DPR} camera={{ fov: CAMERA_FIT.vfovDeg, near: 0.1, far: 120 }} style={{ touchAction: 'none' }}>
      <color attach="background" args={[theme.sky]} />
      {/* The portrait camera sits ~25 units away; fog starts past the truck so only the far street fades. */}
      <fog attach="fog" args={[theme.sky, env.fogNear, env.fogFar]} />
      <Lighting theme={theme} sunOffset={env.light.sunOffset} center={[(level.cols - 1) / 2, 0, (level.rows - 1) / 2 - 1]} halfSize={[level.cols / 2 + 2.5, level.rows / 2 + 3]} />
      {quality.bloom > 0 && <PostFx strength={quality.bloom * (theme.light.bulbIntensity > 0 ? BLOOM_NIGHT_GAIN : 1)} />}
      <CameraRig level={level} />
      <Clock host={host} />
      {import.meta.env.DEV && <DevHooks host={host} />}
      <TruckDressing level={level} theme={theme} bareStreet />
      <LevelEnvironment level={level} env={env} theme={theme} />
      <StationModels level={level} host={host} theme={theme} />
      {/* No floating badges: each station is recognisable from its own model. */}
      <Stations host={host} onTap={onStation} />
      {host.level.movers && <MoversLayer host={host} />}
      {/* Every chef is drawn; in co-op the others are teammates. Long-press clears only your own queue. */}
      {host.state.chefs.map((c) => (
        <Chef key={c.id} host={host} id={c.id} />
      ))}
      <ChefLongPress host={host} id={host.seat} />
      <Customers host={host} />
      <AnimationLayer host={host} customerModel={customerModel} slotX={(slot) => slotX(level, slot)} />
      <PeopleShadows host={host} customerSpot={(slot) => slotX(level, slot)} customerZ={CUSTOMER_Z} tint={theme.shadowTint} />
      <LightPools level={level} theme={theme} />
      <HeatGlow level={level} host={host} />
      <FireEffects level={level} host={host} />
      {quality.sparks && <Sizzle level={level} host={host} />}
      {markers.map((m) => (
        <Marker key={m.id} x={m.x} z={m.z} onDone={() => setMarkers((all) => all.filter((o) => o.id !== m.id))} />
      ))}
      {/* Invisible floor catcher: a tap on bare floor means "walk there". */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(level.cols - 1) / 2, 0.001, (level.rows - 1) / 2]} onPointerDown={onFloor}>
        <planeGeometry args={[level.cols, level.rows]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </Canvas>
  );
}
