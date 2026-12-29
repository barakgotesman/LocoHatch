import { ACTIVE_THEME as THEME } from '../theme';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { riderMover } from '@loco/shared';
import type { LevelDef, StationDef } from '@loco/shared';
import type { GameHost } from '../host';
import { haptic } from '../../services/feedback';
import { stationTop } from '../models/stationBuilders';
import { pickStationNearTap } from '../tapPick';

export const HOLD_MS = 450;
/** Two floor taps on the same tile within this window make a dash. */
export const DOUBLE_TAP_MS = 320;

/**
 * Long-press on your chef clears the action queue. Done with native pointer events and a
 * screen-space distance check, because the chef itself must not intercept taps that are
 * meant for the station standing behind it.
 * @param props.host - running game
 * @param props.id - chef index
 */
export function ChefLongPress({ host, id }: { host: GameHost; id: number }) {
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
 * Expanding ring that appears the instant the player taps, hiding any network or tick delay.
 * @param props.x - tile x
 * @param props.z - tile y
 * @param props.onDone - called when the animation ends
 */
export function Marker({ x, z, onDone }: { x: number; z: number; onDone: () => void }) {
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
export function stationNearTap(level: LevelDef, e: ThreeEvent<PointerEvent>): StationDef | null {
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
