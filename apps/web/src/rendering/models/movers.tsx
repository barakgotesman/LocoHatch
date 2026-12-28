import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MOVER_WARN_TICKS, moverPose } from '@loco/shared';
import type { MoverDef } from '@loco/shared';
import type { GameHost } from '../../features/play/host';
import { matteMat } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { ModelBuilder, cyl, rbox, sphere } from './build';

/**
 * Moving obstacles, display only (decision 0014). Where a mover is comes from the engine's pure
 * `moverPose(def, tick)`; this file only draws it. Each mover is ONE merged mesh (a cart, a cat),
 * the floor markers of all movers are one more merged mesh, and the ghost preview of a cart about
 * to leave reuses the cart geometry, so a mover level costs a handful of draw calls.
 * Reduced motion: no tween between ticks and no bobbing; the floor markers (stop pads, arrows)
 * carry the information on their own.
 */

/** Milliseconds one engine tick lasts, for the in-between blend. */
const TICK_MS = 50;

/** Height of the cart's top, where the carried food sits (matches stationTop for kind cart). */
export const CART_TOP = 0.5;

/** Last tick a host was seen at, and when, so the pose can blend smoothly at 60 fps. */
const seen = new WeakMap<object, { tick: number; at: number }>();

/**
 * A mover's smooth position: the pose of the current tick blended towards the next tick by the
 * real time since that tick began. Never feeds back into the game.
 * @param host - running game
 * @param mover - the mover
 * @param blend - false to snap to the tick (reduced motion)
 * @param out - receives x (tiles) and z (tiles)
 * @returns the same `out`
 */
export function moverRenderPos(host: GameHost, mover: MoverDef, blend: boolean, out: { x: number; z: number }): { x: number; z: number } {
  const tick = host.state.tick;
  const now = performance.now();
  let rec = seen.get(host);
  if (!rec || rec.tick !== tick) {
    rec = { tick, at: now };
    seen.set(host, rec);
  }
  const a = moverPose(mover, tick);
  if (!blend || host.state.phase !== 'playing') {
    out.x = a.x;
    out.z = a.y;
    return out;
  }
  const b = moverPose(mover, tick + 1);
  const k = Math.min(1, (now - rec.at) / TICK_MS);
  out.x = a.x + (b.x - a.x) * k;
  out.z = a.y + (b.y - a.y) * k;
  return out;
}

/**
 * A little hand cart on rails: a wooden bed with a rail, striped awning posts, and wheels.
 * @returns merged, vertex-coloured geometry centred on the tile
 */
export function cartGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  b.add(rbox(0.9, 0.12, 0.8, 0.04), '#8A5A33', { pos: [0, 0.3, 0] });
  b.add(rbox(0.94, 0.07, 0.84, 0.03), '#C98B4E', { pos: [0, 0.4, 0] });
  b.add(rbox(0.86, 0.06, 0.76, 0.02), '#F4E7CF', { pos: [0, 0.47, 0] });
  // Low rim so it reads as a tray, and a flag so it is spotted from the far end of the truck.
  for (const [x, z, w, d] of [[0, 0.4, 0.9, 0.04], [0, -0.4, 0.9, 0.04], [0.45, 0, 0.04, 0.8], [-0.45, 0, 0.04, 0.8]] as const) {
    b.add(rbox(w, 0.08, d, 0.015), '#E8432E', { pos: [x, 0.5, z] });
  }
  b.add(cyl(0.015, 0.015, 0.5, 6), '#D8DEE8', { pos: [-0.4, 0.75, -0.36] });
  b.add(rbox(0.22, 0.14, 0.02, 0.006), '#F2B630', { pos: [-0.3, 0.92, -0.36] });
  for (const x of [-0.3, 0.3]) for (const z of [-0.4, 0.4]) b.add(cyl(0.1, 0.1, 0.06, 10), '#2A2D35', { pos: [x, 0.12, z], rot: [Math.PI / 2, 0, 0] });
  b.add(rbox(0.8, 0.04, 0.05, 0.01), '#2A2D35', { pos: [0, 0.14, 0.4] });
  return b.build();
}

/**
 * A round, curled-up cat: body, head, ears, tail. A cat, nothing more.
 * @returns merged, vertex-coloured geometry centred on the tile
 */
export function catGeometry(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  const fur = '#E39A4B';
  const dark = '#B8681F';
  b.add(sphere(0.3, 12, 9), fur, { pos: [0, 0.3, 0], scale: [1.15, 0.85, 1.4] });
  b.add(sphere(0.2, 12, 9), fur, { pos: [0, 0.5, -0.36] });
  for (const x of [-0.11, 0.11]) b.add(cyl(0, 0.07, 0.14, 4), dark, { pos: [x, 0.7, -0.38] });
  for (const x of [-0.07, 0.07]) b.add(sphere(0.03, 6, 5), '#2A2D35', { pos: [x, 0.54, -0.54] });
  b.add(sphere(0.035, 6, 5), '#F2A0B0', { pos: [0, 0.49, -0.56] });
  // Stripes across the back and a curved tail.
  for (const z of [-0.05, 0.12, 0.28]) b.add(rbox(0.5, 0.03, 0.06, 0.01), dark, { pos: [0, 0.55 - Math.abs(z) * 0.1, z] });
  b.add(cyl(0.035, 0.05, 0.5, 6), fur, { pos: [0.18, 0.42, 0.52], rot: [0.7, 0, -0.3] });
  for (const x of [-0.15, 0.15]) b.add(sphere(0.06, 6, 5), '#F6E7D0', { pos: [x, 0.07, -0.18], scale: [1, 0.6, 1.4] });
  return b.build();
}

/**
 * Floor furniture of every mover: rails and stop pads for a cart, a faint paw trail for a cat.
 * Shapes (a long rail, a square pad), not colours, tell them apart.
 * @param movers - the level's movers
 * @returns one merged geometry, or null if there is nothing to draw
 */
function markerGeometry(movers: readonly MoverDef[]): THREE.BufferGeometry | null {
  const b = new ModelBuilder();
  for (const m of movers) {
    if (m.kind === 'cart') {
      for (let i = 0; i + 1 < m.path.length; i++) {
        const a = m.path[i]!;
        const c = m.path[i + 1]!;
        const horizontal = a.y === c.y;
        const len = Math.abs(c.x - a.x) + Math.abs(c.y - a.y);
        const mx = (a.x + c.x) / 2;
        const mz = (a.y + c.y) / 2;
        for (const side of [-0.28, 0.28]) {
          b.add(rbox(horizontal ? len + 0.2 : 0.05, 0.02, horizontal ? 0.05 : len + 0.2, 0.01), '#6B5B4B', {
            pos: [horizontal ? mx : mx + side, 0.012, horizontal ? mz + side : mz],
          });
        }
        // Sleepers every half tile, so the rail reads as a rail even without colour.
        for (let k = 0; k <= len * 2; k++) {
          const t = k / 2;
          b.add(rbox(horizontal ? 0.07 : 0.7, 0.014, horizontal ? 0.7 : 0.07, 0.006), '#A9855B', {
            pos: [horizontal ? Math.min(a.x, c.x) + t : a.x, 0.008, horizontal ? a.y : Math.min(a.y, c.y) + t],
          });
        }
      }
      // Square stop pad with a corner mark at every stop: the cart is only usable standing on one.
      for (const p of m.path) {
        b.add(rbox(0.96, 0.016, 0.96, 0.02), '#F2B630', { pos: [p.x, 0.018, p.y] });
        b.add(rbox(0.82, 0.02, 0.82, 0.02), '#FBE9B7', { pos: [p.x, 0.02, p.y] });
      }
    } else {
      // Paw prints along the cat's loop: small pads, never blocking, always readable.
      for (let i = 0; i < m.path.length; i++) {
        const p = m.path[i]!;
        b.add(sphere(0.07, 6, 4), '#C9B79A', { pos: [p.x, 0.02, p.y + 0.12], scale: [1, 0.2, 1] });
        for (const dx of [-0.1, 0, 0.1]) b.add(sphere(0.035, 6, 4), '#C9B79A', { pos: [p.x + dx, 0.02, p.y - 0.04], scale: [1, 0.2, 1] });
      }
    }
  }
  return b.empty ? null : b.build();
}

const ghostMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false });

/**
 * Every mover of the level: floor markers, the mover bodies, and the ghost of a cart that is
 * about to leave (shown at the stop it is heading to, from half a second before it goes).
 * @param props.host - running game
 */
export function MoversLayer({ host }: { host: GameHost }) {
  const reduced = usePrefersReducedMotion();
  const movers = host.level.movers ?? [];
  const bodies = useRef<(THREE.Mesh | null)[]>([]);
  const ghosts = useRef<(THREE.Mesh | null)[]>([]);
  const geos = useMemo(() => ({ cart: cartGeometry(), cat: catGeometry(), markers: markerGeometry(movers) }), [movers]);
  const tmp = useMemo(() => ({ x: 0, z: 0 }), []);

  useFrame(({ clock }) => {
    movers.forEach((m, i) => {
      const body = bodies.current[i];
      if (!body) return;
      moverRenderPos(host, m, !reduced, tmp);
      const pose = moverPose(m, host.state.tick);
      body.position.set(tmp.x, 0, tmp.z);
      if (m.kind === 'cat') {
        // Face the way it is walking; a gentle bob while it moves (held still for reduced motion).
        const next = m.path[pose.nextStop]!;
        const dx = next.x - pose.x;
        const dz = next.y - pose.y;
        if (dx !== 0 || dz !== 0) body.rotation.y = Math.atan2(-dx, -dz);
        body.position.y = reduced || pose.dwelling ? 0 : Math.abs(Math.sin(clock.elapsedTime * 9)) * 0.05;
      }
      const ghost = ghosts.current[i];
      if (ghost) {
        // The warning: a see-through cart at the next stop, so nobody is surprised by where it lands.
        // With reduced motion it stays up for the whole dwell as a static marker.
        const warn = pose.dwelling && (reduced || pose.ticksLeft <= MOVER_WARN_TICKS * 4);
        ghost.visible = warn;
        if (warn) {
          const to = m.path[pose.nextStop]!;
          ghost.position.set(to.x, 0, to.y);
        }
      }
    });
  });

  return (
    <group raycast={() => null}>
      {geos.markers && <mesh geometry={geos.markers} material={matteMat} receiveShadow raycast={() => null} />}
      {movers.map((m, i) => (
        <group key={m.id}>
          {/* The cart's body is drawn here (its station has no static model); the cat is only this. */}
          <mesh ref={(el) => (bodies.current[i] = el)} geometry={m.kind === 'cart' ? geos.cart : geos.cat} material={matteMat} castShadow raycast={() => null} />
          {m.kind === 'cart' && <mesh ref={(el) => (ghosts.current[i] = el)} geometry={geos.cart} material={ghostMaterial} visible={false} raycast={() => null} />}
        </group>
      ))}
    </group>
  );
}
