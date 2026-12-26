import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { isWalkable } from '@loco/shared';
import type { IngredientItem, LevelDef, StationDef } from '@loco/shared';
import type { LocalHost } from '../features/play/host';
import { useHud } from '../features/play/hudStore';
import { haptic, tapFeedback } from '../services/feedback';
import { STATION_COLOR, NIGHT } from './theme';
import { DevHooks } from './DevHooks';
import { ChopBar, CookBar, IngredientMesh, itemHeight, ThingMesh } from './Things';

const HOLD_MS = 450;
/** Two floor taps on the same tile within this window make a dash. */
const DOUBLE_TAP_MS = 320;

/** Icon floating above each kind of station, so the truck reads without any text. */
const STATION_ICON: Partial<Record<StationDef['kind'], string>> = {
  plateRack: '🍽️',
  grill: '🔥',
  board: '🔪',
  fryer: '🍟',
  hatch: '🛎️',
  trash: '🗑️',
};

/**
 * A fresh ingredient as it sits in its crate.
 * @param id - ingredient id
 * @returns the raw item
 */
function crateItem(id: string): IngredientItem {
  return { id, cook: 'raw', perfect: false, chopped: false };
}

const emojiTextures = new Map<string, THREE.CanvasTexture>();

/**
 * Draw an emoji to a texture once and reuse it (sprites share one texture per emoji).
 * @param emoji - the character to draw
 * @returns a cached texture
 */
function emojiTexture(emoji: string): THREE.CanvasTexture {
  let tex = emojiTextures.get(emoji);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = '96px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, 64, 70);
    }
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    emojiTextures.set(emoji, tex);
  }
  return tex;
}

/**
 * Camera-facing emoji billboard that ignores taps.
 * @param props.emoji - what to show
 * @param props.y - height above the station base
 */
function Icon({ emoji, y }: { emoji: string; y: number }) {
  return (
    <sprite position={[0, y, 0]} scale={[0.62, 0.62, 1]} raycast={() => null}>
      <spriteMaterial map={emojiTexture(emoji)} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/**
 * Fit the whole truck on any portrait or landscape screen, looking down at a diorama angle.
 * @param props.level - level whose grid must fit
 */
function CameraRig({ level }: { level: LevelDef }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    const vfov = (35 * Math.PI) / 180;
    const elevation = (66 * Math.PI) / 180;
    const cx = (level.cols - 1) / 2;
    // Look slightly toward the hatch so the customer queue above the truck stays in frame.
    const cz = (level.rows - 1) / 2 - 0.6;
    const halfW = level.cols / 2 + 1.1;
    const halfD = level.rows / 2 + 1.9;
    const distW = halfW / (Math.tan(vfov / 2) * aspect);
    const distH = (halfD * Math.sin(elevation) + 0.9) / Math.tan(vfov / 2);
    const dist = Math.max(distW, distH);
    camera.position.set(cx, Math.sin(elevation) * dist, cz + Math.cos(elevation) * dist);
    camera.lookAt(cx, 0, cz);
    camera.updateProjectionMatrix();
  }, [camera, size, level]);
  return null;
}

/**
 * Drives the host from the render loop so game time and drawing share one clock.
 * @param props.host - the running game
 */
function Clock({ host }: { host: LocalHost }) {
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
function ChefLongPress({ host, id }: { host: LocalHost; id: number }) {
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

/**
 * Two-tone checkered floor in one draw call.
 * @param props.level - level whose grid to draw
 */
function Floor({ level }: { level: LevelDef }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const a = new THREE.Color(NIGHT.floorA);
    const b = new THREE.Color(NIGHT.floorB);
    let i = 0;
    for (let y = 0; y < level.rows; y++) {
      for (let x = 0; x < level.cols; x++) {
        mesh.setMatrixAt(i, m.makeTranslation(x, -0.05, y));
        mesh.setColorAt(i, (x + y) % 2 === 0 ? a : b);
        i++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [level]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, level.cols * level.rows]} receiveShadow>
      <boxGeometry args={[1, 0.1, 1]} />
      <meshStandardMaterial roughness={0.9} />
    </instancedMesh>
  );
}

/**
 * Truck shell (low walls, trim, awning) and the street around it.
 * @param props.level - level whose size to wrap
 */
function Truck({ level }: { level: LevelDef }) {
  const w = level.cols;
  const h = level.rows;
  const wall = (x: number, z: number, sx: number, sz: number, color: string, height = 0.5) => (
    <mesh position={[x, height / 2 - 0.1, z]} castShadow receiveShadow>
      <boxGeometry args={[sx, height, sz]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </mesh>
  );
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(w - 1) / 2, -0.12, (h - 1) / 2]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color={NIGHT.street} roughness={1} />
      </mesh>
      {wall(-0.85, (h - 1) / 2, 0.3, h + 0.4, NIGHT.body)}
      {wall(w - 0.15, (h - 1) / 2, 0.3, h + 0.4, NIGHT.body)}
      {wall((w - 1) / 2, h - 0.35, w + 0.6, 0.3, NIGHT.body)}
      {wall((w - 1) / 2, -0.85, w + 0.6, 0.3, NIGHT.body, 0.4)}
      {wall(-0.85, (h - 1) / 2, 0.34, h + 0.44, NIGHT.trim, 0.06)}
      {wall(w - 0.15, (h - 1) / 2, 0.34, h + 0.44, NIGHT.trim, 0.06)}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[1.8 + i * 0.6, 1.45, -0.75]} rotation={[0.35, 0, 0]} castShadow>
          <boxGeometry args={[0.6, 0.06, 0.8]} />
          <meshStandardMaterial color={i % 2 === 0 ? NIGHT.accent : '#FFFFFF'} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * A station block with whatever sits on it. Taps are captured here, so tapping a tall block
 * counts as tapping that station even though its top is drawn over neighbouring floor.
 * @param props.def - static station data
 * @param props.host - running game
 * @param props.onTap - called with the station when tapped
 */
function Station({ def, host, onTap }: { def: StationDef; host: LocalHost; onTap: (def: StationDef) => void }) {
  const st = host.state.stations[def.id];
  const color = STATION_COLOR[def.kind];
  const height = def.kind === 'counter' || def.kind === 'board' ? 0.55 : def.kind === 'trash' ? 0.7 : 0.62;
  return (
    <group position={[def.pos.x, 0, def.pos.y]}>
      <mesh
        position={[0, height / 2, 0]}
        castShadow
        receiveShadow
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onTap(def);
        }}
      >
        <boxGeometry args={[0.94, height, 0.94]} />
        <meshStandardMaterial color={color} roughness={def.kind === 'counter' ? 0.35 : 0.7} metalness={def.kind === 'counter' ? 0.5 : 0} />
      </mesh>
      {def.kind === 'fryer' && (
        <mesh position={[0, height + 0.01, 0]} raycast={() => null}>
          <boxGeometry args={[0.76, 0.03, 0.76]} />
          <meshStandardMaterial color="#E0A030" emissive="#B06A00" emissiveIntensity={st?.thing ? 0.8 : 0.25} />
        </mesh>
      )}
      {def.kind === 'grill' && (
        <mesh position={[0, height + 0.01, 0]} raycast={() => null}>
          <boxGeometry args={[0.8, 0.03, 0.8]} />
          <meshStandardMaterial color="#FF6B2C" emissive="#FF4A00" emissiveIntensity={st?.thing ? 1.2 : 0.35} />
        </mesh>
      )}
      {def.kind === 'board' && (
        <mesh position={[0, height + 0.015, 0]} raycast={() => null}>
          <boxGeometry args={[0.78, 0.03, 0.6]} />
          <meshStandardMaterial color="#F1D3A8" roughness={0.8} />
        </mesh>
      )}
      {def.kind === 'trash' && (
        <mesh position={[0, height + 0.01, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.32, 0.28, 0.04, 16]} />
          <meshStandardMaterial color="#0e1a12" />
        </mesh>
      )}
      <group position={[0, height + 0.03, 0]} raycast={() => null}>
        {def.kind === 'crate' && [0, 1, 2].map((i) => def.ingredient && (
          <group key={i} position={[(i - 1) * 0.02, i * itemHeight(crateItem(def.ingredient)) * 0.9, 0]}>
            <IngredientMesh item={crateItem(def.ingredient)} y={0} />
          </group>
        ))}
        {def.kind === 'plateRack' && [0, 1, 2].map((i) => (
          <mesh key={i} position={[0, i * 0.05 + 0.03, 0]}>
            <cylinderGeometry args={[0.34, 0.3, 0.04, 20]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))}
        {st?.thing && <ThingMesh thing={st.thing} />}
      </group>
      {STATION_ICON[def.kind] && <Icon emoji={STATION_ICON[def.kind]!} y={def.kind === 'grill' || def.kind === 'fryer' ? 1.45 : 1.15} />}
      {(def.kind === 'grill' || def.kind === 'fryer') && st?.thing?.kind === 'ingredient' && (
        <CookBar itemId={st.thing.item.id} ticks={st.progressTicks} />
      )}
      {def.kind === 'board' && st?.thing?.kind === 'ingredient' && !st.thing.item.chopped && (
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
function Stations({ host, onTap }: { host: LocalHost; onTap: (def: StationDef) => void }) {
  useHud((s) => s.tick);
  return (
    <>
      {host.level.stations.map((def) => (
        <Station key={def.id} def={def} host={host} onTap={onTap} />
      ))}
    </>
  );
}

/**
 * The player's chef: smooth movement, walking bob, held item, queue dots, long-press to clear.
 * @param props.host - running game
 * @param props.id - chef index
 */
function Chef({ host, id }: { host: LocalHost; id: number }) {
  useHud((s) => s.tick);
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const last = useRef({ x: 0, y: 0 });
  const heading = useRef(0);
  const chef = host.state.chefs[id];

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const p = host.chefPos(id);
    const dx = p.x - last.current.x;
    const dy = p.y - last.current.y;
    const moving = Math.hypot(dx, dy) > 0.002;
    if (moving) heading.current = Math.atan2(dx, dy);
    last.current = p;
    g.position.set(p.x, 0, p.y);
    // Ease the turn so the chef does not snap between headings.
    g.rotation.y += Math.atan2(Math.sin(heading.current - g.rotation.y), Math.cos(heading.current - g.rotation.y)) * 0.25;
    if (body.current) body.current.position.y = moving ? Math.abs(Math.sin(clock.elapsedTime * 14)) * 0.07 : 0;
  });

  if (!chef) return null;
  return (
    <group ref={group}>
      {/* The body ignores pointers: a chef standing in front of a station must not swallow its taps. */}
      <group ref={body} raycast={() => null}>
        <mesh position={[0, 0.5, 0]} castShadow>
          <capsuleGeometry args={[0.24, 0.42, 6, 14]} />
          <meshStandardMaterial color="#F2F2F2" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.5, 0.1]} castShadow>
          <capsuleGeometry args={[0.245, 0.3, 6, 14]} />
          <meshStandardMaterial color="#E8432E" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.02, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.14, 16]} />
          <meshStandardMaterial color="#FFFFFF" />
        </mesh>
        {[-0.07, 0.07].map((x) => (
          <mesh key={x} position={[x, 0.82, 0.2]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshBasicMaterial color="#1a1a2a" />
          </mesh>
        ))}
      </group>
      {chef.held && (
        <group position={[0, 1.25, 0]} raycast={() => null}>
          <ThingMesh thing={chef.held} />
        </group>
      )}
      {chef.queue.map((_, i) => (
        <mesh key={i} position={[(i - (chef.queue.length - 1) / 2) * 0.22, 1.85, 0]}>
          <sphereGeometry args={[0.09, 10, 10]} />
          <meshBasicMaterial color={NIGHT.trim} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Customers lined up outside the hatch, one per open ticket, so waiting has a face.
 * @param props.level - level (for hatch x positions)
 */
function Customers({ level }: { level: LevelDef }) {
  const tickets = useHud((s) => s.tickets);
  const hatchXs = level.stations.filter((s) => s.kind === 'hatch').map((s) => s.pos.x);
  const colors = ['#8E7DBE', '#E07A5F', '#81B29A', '#F2CC8F', '#6D9DC5'];
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    refs.current.forEach((g, i) => {
      if (g) g.position.y = Math.abs(Math.sin(clock.elapsedTime * 2 + i * 1.7)) * 0.04;
    });
  });
  return (
    <>
      {tickets.map((t, i) => {
        const x = hatchXs[i % hatchXs.length] ?? 3;
        return (
          <group key={t.id} position={[x, 0, -2.3]}>
            <group ref={(el) => (refs.current[i] = el)}>
              <mesh position={[0, 0.5, 0]} castShadow>
                <capsuleGeometry args={[0.25, 0.4, 6, 14]} />
                <meshStandardMaterial color={colors[t.id % colors.length]} roughness={0.7} />
              </mesh>
              <mesh position={[0, 1.0, 0]} castShadow>
                <sphereGeometry args={[0.2, 14, 14]} />
                <meshStandardMaterial color="#E9C9A6" roughness={0.8} />
              </mesh>
            </group>
          </group>
        );
      })}
    </>
  );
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
      <meshBasicMaterial color={NIGHT.trim} transparent depthWrite={false} />
    </mesh>
  );
}

/**
 * The 3D game view. Renders engine state and turns pointer taps into intents; holds no rules.
 * @param props.host - the running game
 */
export function GameScene({ host }: { host: LocalHost }) {
  const level = host.level;
  const [markers, setMarkers] = useState<{ id: number; x: number; z: number }[]>([]);
  const nextId = useRef(0);
  const lastFloorTap = useRef<{ x: number; y: number; at: number } | null>(null);

  const addMarker = useCallback((x: number, z: number) => {
    const id = nextId.current++;
    setMarkers((m) => [...m.slice(-3), { id, x, z }]);
  }, []);

  const onStation = useCallback(
    (def: StationDef) => {
      if (!host.running) return;
      tapFeedback();
      addMarker(def.pos.x, def.pos.y);
      host.send({ type: 'tapStation', chef: 0, stationId: def.id });
    },
    [host, addMarker],
  );

  const onFloor = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (!host.running) return;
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
        host.send({ type: 'dash', chef: 0, to });
        return;
      }
      lastFloorTap.current = { x: to.x, y: to.y, at: now };
      host.send({ type: 'tapFloor', chef: 0, to });
    },
    [host, level, addMarker],
  );

  return (
    <Canvas shadows dpr={[1, 2]} camera={{ fov: 35, near: 0.1, far: 120 }} style={{ touchAction: 'none' }}>
      <color attach="background" args={[NIGHT.sky]} />
      <fog attach="fog" args={[NIGHT.sky, 18, 40]} />
      <hemisphereLight args={['#8C86C9', '#2A2548', 0.9]} />
      <directionalLight
        position={[-3, 11, 6]}
        intensity={2.2}
        color="#CFC8FF"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0004}
      />
      <pointLight position={[3, 2.2, 2]} intensity={9} color="#FFB36B" distance={9} />
      <pointLight position={[3, 2.2, 6]} intensity={7} color="#FFB36B" distance={9} />
      <CameraRig level={level} />
      <Clock host={host} />
      {import.meta.env.DEV && <DevHooks host={host} />}
      <Floor level={level} />
      <Truck level={level} />
      <Stations host={host} onTap={onStation} />
      <Chef host={host} id={0} />
      <ChefLongPress host={host} id={0} />
      <Customers level={level} />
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
