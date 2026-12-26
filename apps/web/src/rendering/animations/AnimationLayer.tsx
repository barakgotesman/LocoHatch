/**
 * Everything that animates outside an existing mesh: items in flight, the knife, leaving
 * customers and particles. Mount once per scene, after the component that steps the host, so a
 * new state is picked up in the same frame it was produced.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Color, MeshBasicMaterial, Object3D } from 'three';
import type { BufferGeometry, Group, InstancedMesh, Mesh } from 'three';
import type { StationDef } from '@loco/shared';
import type { GameHost } from '../../features/play/host';
import { STATION } from '../ids';
import { matteMat } from '../materials';
import { stationTop } from '../models/stations';
import { usePrefersReducedMotion } from '../motion';
import { ThingMesh } from '../Things';
import { BURSTS, getDirector } from './director';
import type { Director, Ghost, Leaver } from './director';
import { CAPACITY, SHAPE, emit, particleSize, updatePool } from './particles';
import { knifeGeometry, particleGeometries } from './props';
import { MS, arcLift, easeOut, knifeHeight, progress } from './timing';

/** Height of carried items above the floor (matches the chef's held anchor). */
const HANDS_Y = 1.6;
/** Where customers stand, z in tiles. */
export const CUSTOMER_Z = -2.3;

/**
 * One item in the air between hands and a station, or sliding out of the hatch.
 * @param props.host - running game
 * @param props.director - animation state
 * @param props.ghost - what flies
 */
function Flight({ host, director, ghost }: { host: GameHost; director: Director; ghost: Ghost }) {
  const group = useRef<Group>(null);
  const landed = useRef(false);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const now = performance.now();
    const { cue, start, land, end } = ghost;
    const s = cue.station;
    const top = stationTop(s.kind) + 0.03;
    const hand = host.chefPos(cue.chef);
    const t = easeOut(progress(now, start, land - start));
    const toChef = cue.to === 'chef';
    const ax = toChef ? s.pos.x : hand.x;
    const ay = toChef ? top : HANDS_Y;
    const az = toChef ? s.pos.y : hand.y;
    const bx = toChef ? hand.x : s.pos.x;
    const by = toChef ? HANDS_Y : top;
    const bz = toChef ? hand.y : s.pos.y;
    let x = ax + (bx - ax) * t;
    let y = ay + (by - ay) * t + arcLift(t, 0.45);
    let z = az + (bz - az) * t;
    let scale = 1;
    let spin = 0;
    if (cue.kind === 'trash') {
      // Tumbles and shrinks into the bin.
      scale = 1 - 0.75 * t;
      spin = t * Math.PI * 1.5;
    }
    if (now >= land) {
      if (!landed.current && cue.kind === 'trash') director.burstAt(BURSTS.dust, s, 0.1);
      landed.current = true;
      if (cue.kind === 'serve') {
        // The plate slides out through the window to the customer.
        const out = progress(now, land, end - land);
        x = s.pos.x;
        y = top;
        z = s.pos.y - 1.3 * easeOut(out);
        scale = out > 0.7 ? 1 - (out - 0.7) / 0.3 : 1;
      }
    }
    g.visible = now < end;
    g.position.set(x, y, z);
    g.rotation.x = spin;
    g.scale.setScalar(scale);
  });

  return (
    <group ref={group} visible={false}>
      <ThingMesh thing={ghost.cue.item} />
    </group>
  );
}

/**
 * A knife over a board, visible only while someone is chopping on it.
 * @param props.director - animation state
 * @param props.def - the board
 * @param props.reduced - hold still
 */
function Knife({ director, def, reduced }: { director: Director; def: StationDef; reduced: boolean }) {
  const mesh = useRef<Mesh>(null);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const now = performance.now();
    const fx = director.station(def.id);
    m.visible = now < fx.chopUntil;
    if (!m.visible || reduced) return;
    const h = knifeHeight(now);
    m.position.y = stationTop(def.kind) + 0.12 + h * 0.26;
    m.rotation.z = h * 0.25;
    // Crumbs fly on the downstroke.
    if (h < 0.3 && now >= fx.spatterAt) {
      fx.spatterAt = now + MS.chop * 0.8;
      director.burstAt(BURSTS.crumbs, def, 0.1);
    }
  });
  return (
    <mesh
      ref={mesh}
      geometry={knifeGeometry()}
      material={matteMat}
      visible={false}
      position={[def.pos.x + 0.12, stationTop(def.kind) + 0.16, def.pos.y + 0.12]}
      raycast={() => null}
    />
  );
}

/**
 * A customer on the way out: a happy hop with stars, or a head shake and a huff.
 * @param props.director - animation state
 * @param props.leaver - who
 * @param props.x - where they stood
 * @param props.geometry - their model
 * @param props.reduced - stand still, then vanish
 */
function LeavingCustomer({
  director,
  leaver,
  x,
  geometry,
  reduced,
}: {
  director: Director;
  leaver: Leaver;
  x: number;
  geometry: BufferGeometry;
  reduced: boolean;
}) {
  const group = useRef<Group>(null);
  useEffect(() => {
    emit(director.pool, leaver.happy ? BURSTS.stars : BURSTS.angry, x, 1.6, CUSTOMER_Z, reduced);
  }, [director, leaver, x, reduced]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const t = progress(performance.now(), leaver.start, MS.leave);
    if (reduced) {
      g.visible = t < 0.6;
      return;
    }
    const walk = t < 0.45 ? 0 : (t - 0.45) / 0.55;
    const react = t < 0.45 ? t / 0.45 : 1;
    const hop = leaver.happy && react < 1 ? Math.abs(Math.sin(react * Math.PI * 2)) * 0.3 : 0;
    g.position.set(x + walk * (leaver.happy ? 0.9 : 0.4), hop, CUSTOMER_Z - walk * 1.1);
    g.rotation.y = easeOut(walk * 3) * Math.PI * (leaver.happy ? 0.75 : 1);
    g.rotation.z = !leaver.happy && react < 1 ? Math.sin(react * Math.PI * 6) * 0.18 : 0;
    g.scale.setScalar(walk > 0.6 ? 1 - (walk - 0.6) / 0.4 : 1);
  });

  return (
    <group ref={group} position={[x, 0, CUSTOMER_Z]}>
      <mesh geometry={geometry} material={matteMat} raycast={() => null} />
    </group>
  );
}

const particleMat = new MeshBasicMaterial();
const dummy = new Object3D();
const tint = new Color();

/**
 * The particle pool, one instanced mesh (one draw call, none when empty) per shape.
 * @param props.director - animation state
 */
function Particles({ director }: { director: Director }) {
  const geometries = useMemo(() => particleGeometries(), []);
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries]);

  useFrame((_, delta) => {
    const pool = director.pool;
    updatePool(pool, Math.min(delta, 0.05));
    for (let shape = 0; shape < geometries.length; shape++) {
      const mesh = meshes.current[shape];
      if (!mesh) continue;
      let n = 0;
      for (let i = 0; i < CAPACITY; i++) {
        const size = pool.shape[i] === shape ? particleSize(pool, i) : 0;
        if (size <= 0) continue;
        dummy.position.set(pool.pos[i * 3]!, pool.pos[i * 3 + 1]!, pool.pos[i * 3 + 2]!);
        // Coins spin on the spot; stars and bits face up toward the high camera.
        const age = pool.total[i]! - pool.life[i]!;
        if (shape === SHAPE.coin) dummy.rotation.set(-0.5, age * 12 + i, 0);
        else dummy.rotation.set(-1.1, 0, i + age * 3);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        mesh.setColorAt(n, tint.setHex(pool.color[i]!));
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      {geometries.map((geometry, shape) => (
        <instancedMesh
          key={shape}
          ref={(el) => {
            meshes.current[shape] = el;
            // Nothing to draw until the first burst.
            if (el) el.count = 0;
          }}
          args={[geometry, particleMat, CAPACITY]}
          frustumCulled={false}
          raycast={() => null}
        />
      ))}
    </>
  );
}

/**
 * The animation layer of a game.
 * @param props.host - running game
 * @param props.customerModel - the model used for a ticket's customer
 * @param props.slotX - x position of a place in the queue
 */
export function AnimationLayer({
  host,
  customerModel,
  slotX,
}: {
  host: GameHost;
  customerModel: (ticketId: number) => BufferGeometry;
  slotX: (slot: number) => number;
}) {
  const director = getDirector(host);
  const reduced = usePrefersReducedMotion();
  const [, setVersion] = useState(0);
  const shown = useRef(0);

  useFrame(() => {
    const d = getDirector(host);
    const now = performance.now();
    d.reduced = reduced;
    d.sync(host.state, now);
    d.prune(now);
    if (shown.current !== d.version) {
      shown.current = d.version;
      setVersion(d.version);
    }
  });

  return (
    <>
      {director.ghosts.map((g) => (
        <Flight key={g.id} host={host} director={director} ghost={g} />
      ))}
      {host.level.stations
        .filter((s) => s.kind === STATION.board)
        .map((s) => (
          <Knife key={s.id} director={director} def={s} reduced={reduced} />
        ))}
      {director.leavers.map((l) => (
        <LeavingCustomer
          key={l.id}
          director={director}
          leaver={l}
          x={slotX(l.slot)}
          geometry={customerModel(l.ticketId)}
          reduced={reduced}
        />
      ))}
      <Particles director={director} />
    </>
  );
}
