import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { LevelDef, StationDef, StationKind } from '@loco/shared';
import { STATION } from '../ids';
import type { GameHost } from '../host';
import { MAT_KEYS, MATERIALS, glowMat, lampMat } from '../materials';
import type { MatKey } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { STATION_COLOR } from '../theme';
import type { Theme } from '../theme';
import { ModelBuilder, shade } from './build';
import { BUILDERS, FULL_RACK, HEAT, MAX_DIRTY_PLATES, MAX_RACK_PLATES, fallback, plateRack, sink, stationTop } from './stationBuilders';
import type { Builders, HeatKind, StationModel } from './stationBuilders';
import { HeatPuffs } from './HeatPuffs';

const modelCache = new WeakMap<Theme, Map<string, StationModel>>();

/**
 * Get the model for a station kind under a theme, building it on first use.
 * @param kind - station kind
 * @param theme - active theme
 * @param plates - plate racks only: how many plates to draw in the stacks (default: a full rack)
 * @returns cached model
 */
export function stationModel(kind: string, theme: Theme, plates?: number): StationModel {
  let byKind = modelCache.get(theme);
  if (!byKind) {
    byKind = new Map();
    modelCache.set(theme, byKind);
  }
  // Racks are cached per plate count, so changing the count swaps geometry and nothing else.
  const shown =
    (kind === STATION.plateRack || kind === STATION.sink) && plates !== undefined
      ? Math.max(0, Math.min(kind === STATION.sink ? MAX_DIRTY_PLATES : MAX_RACK_PLATES, plates))
      : undefined;
  const key = shown === undefined ? kind : `${kind}#${shown}`;
  let model = byKind.get(key);
  if (!model) {
    const b: Builders = { matte: new ModelBuilder(), steel: new ModelBuilder(), wood: new ModelBuilder(), lamp: new ModelBuilder() };
    const builder =
      shown !== undefined
        ? (bb: Builders, t: Theme) => (kind === STATION.sink ? sink(bb, t, shown) : plateRack(bb, t, shown))
        : Object.hasOwn(BUILDERS, kind) ? BUILDERS[kind as StationKind] : undefined;
    let heat: StationModel['heat'];
    if (builder) heat = builder(b, theme);
    else fallback(b, theme);
    const parts: StationModel['parts'] = {};
    const ao = { floor: 0, reach: stationTop(kind), strength: 0.34, tint: theme.shadowTint };
    for (const slot of MAT_KEYS) if (!b[slot].empty) parts[slot] = shade(b[slot].build(), ao);
    model = { parts, heat, lamp: b.lamp.empty ? undefined : b.lamp.build() };
    byKind.set(key, model);
  }
  return model;
}

/**
 * Place one instance per station of a kind.
 * @param mesh - instanced mesh
 * @param defs - stations of that kind
 */
function placeInstances(mesh: THREE.InstancedMesh, defs: readonly StationDef[]): void {
  const m = new THREE.Matrix4();
  defs.forEach((d, i) => mesh.setMatrixAt(i, m.makeTranslation(d.pos.x, 0, d.pos.y)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/**
 * One material slot of one station kind, drawn for every station of that kind at once.
 * @param props.geometry - merged geometry
 * @param props.material - shared material
 * @param props.defs - stations of that kind
 */
function KindPart({ geometry, material, defs }: { geometry: THREE.BufferGeometry; material: THREE.Material; defs: readonly StationDef[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (ref.current) placeInstances(ref.current, defs);
  }, [defs]);
  return <instancedMesh ref={ref} args={[geometry, material, defs.length]} castShadow receiveShadow raycast={() => null} />;
}

/**
 * Every plate rack of the level. The racks share one pool, so they all show the same stack: its
 * height is the number of plates left (shape, not colour). When the count changes the parts are
 * rebuilt from a cached geometry for that count; the number of meshes, and so draw calls, stays the
 * same. Display only: it reads the pool, it never changes it.
 * @param props.defs - the rack stations
 * @param props.host - running game
 * @param props.theme - active theme
 */
function RackKind({ defs, host, theme }: { defs: readonly StationDef[]; host: GameHost; theme: Theme }) {
  // A state from an older server may not carry the pool: draw the full rack then.
  const read = (): number => (typeof host.state.plates === 'number' ? host.state.plates : FULL_RACK);
  const [count, setCount] = useState(read);
  useFrame(() => {
    const now = read();
    if (now !== count) setCount(now);
  });
  const model = stationModel(STATION.plateRack, theme, count);
  return (
    <group>
      {(Object.keys(model.parts) as MatKey[]).map((slot) => (
        <KindPart key={`${slot}-${count}`} geometry={model.parts[slot]!} material={MATERIALS[slot]} defs={defs} />
      ))}
    </group>
  );
}

/**
 * Every sink of the level. They share one dirty pile (the level's count), drawn as a leaning stack
 * of stained plates whose height is the count. Display only: it reads the count.
 * @param props.defs - the sink stations
 * @param props.host - running game
 * @param props.theme - active theme
 */
function SinkKind({ defs, host, theme }: { defs: readonly StationDef[]; host: GameHost; theme: Theme }) {
  const read = (): number => host.state.dirty ?? 0;
  const [count, setCount] = useState(read);
  useFrame(() => {
    const now = read();
    if (now !== count) setCount(now);
  });
  const model = stationModel(STATION.sink, theme, count);
  return (
    <group>
      {(Object.keys(model.parts) as MatKey[]).map((slot) => (
        <KindPart key={`${slot}-${count}`} geometry={model.parts[slot]!} material={MATERIALS[slot]} defs={defs} />
      ))}
    </group>
  );
}

const HOT: Record<HeatKind, THREE.Color> = { [HEAT.grill]: new THREE.Color(STATION_COLOR.heatHot), [HEAT.oil]: new THREE.Color(STATION_COLOR.oilHot) };
const IDLE: Record<HeatKind, THREE.Color> = { [HEAT.grill]: new THREE.Color(STATION_COLOR.heatIdle), [HEAT.oil]: new THREE.Color(STATION_COLOR.oilIdle) };
const tmpHeat = new THREE.Color();

/**
 * The hot surface of every grill or fryer: dim when empty, bright (and gently pulsing unless the
 * player prefers reduced motion) while something is on it. Display only: it reads state, it
 * never decides anything.
 * @param props.geometry - hot surface geometry
 * @param props.kind - grill plate or fryer oil
 * @param props.defs - stations of that kind
 * @param props.host - running game
 */
function KindHeat({ geometry, kind, defs, host }: { geometry: THREE.BufferGeometry; kind: HeatKind; defs: readonly StationDef[]; host: GameHost }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    placeInstances(mesh, defs);
    // instanceColor must exist before the first render, or the shader compiles without it.
    defs.forEach((_, i) => mesh.setColorAt(i, IDLE[kind]));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [defs, kind]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    defs.forEach((d, i) => {
      const busy = !!host.state.stations[d.id]?.thing;
      if (busy) {
        const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(clock.elapsedTime * 6 + i);
        tmpHeat.copy(HOT[kind]).multiplyScalar(pulse);
      } else tmpHeat.copy(IDLE[kind]);
      mesh.setColorAt(i, tmpHeat);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geometry, glowMat, defs.length]} raycast={() => null} />;
}


/**
 * Every station body in the level, instanced by kind, plus heat glow and steam.
 * @param props.level - level whose stations to draw
 * @param props.host - running game (read only, for heat and steam)
 * @param props.theme - active theme
 */
export function StationModels({ level, host, theme }: { level: LevelDef; host: GameHost; theme: Theme }) {
  const groups = useMemo(() => {
    const byKind = new Map<string, StationDef[]>();
    for (const s of level.stations) {
      const list = byKind.get(s.kind) ?? [];
      list.push(s);
      byKind.set(s.kind, list);
    }
    return [...byKind.entries()];
  }, [level]);
  const heatDefs = useMemo(() => level.stations.filter((s) => stationModel(s.kind, theme).heat), [level, theme]);
  // Every station's unlit accents in one mesh.
  const lamps = useMemo(() => {
    const b = new ModelBuilder();
    for (const s of level.stations) {
      const lamp = stationModel(s.kind, theme).lamp;
      if (lamp) b.addBaked(lamp, { pos: [s.pos.x, 0, s.pos.y] });
    }
    return b.empty ? null : b.build();
  }, [level, theme]);
  return (
    <group>
      {lamps && <mesh geometry={lamps} material={lampMat} raycast={() => null} />}
      {groups.map(([kind, defs]) => {
        if (kind === STATION.plateRack) return <RackKind key={kind} defs={defs} host={host} theme={theme} />;
        if (kind === STATION.sink) return <SinkKind key={kind} defs={defs} host={host} theme={theme} />;
        const model = stationModel(kind, theme);
        return (
          <group key={kind}>
            {(Object.keys(model.parts) as MatKey[]).map((slot) => (
              <KindPart key={slot} geometry={model.parts[slot]!} material={MATERIALS[slot]} defs={defs} />
            ))}
            {model.heat && <KindHeat geometry={model.heat.geometry} kind={model.heat.kind} defs={defs} host={host} />}
          </group>
        );
      })}
      <HeatPuffs defs={heatDefs} host={host} />
    </group>
  );
}
