import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import type { StationDef } from '@loco/shared';
import { COOK, THING } from '../ids';
import type { GameHost } from '../host';
import { puffMat } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { stationTop } from './stationBuilders';

const PUFFS_PER_STATION = 3;
const puffGeometry = new THREE.IcosahedronGeometry(1, 1);
const STEAM = new THREE.Color('#FFFFFF');
const SMOKE = new THREE.Color('#2A2A30');
const tmpMatrix = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();

/**
 * Steam over every busy grill or fryer, turning into dark smoke once the food has burnt. Puffs
 * are a shape signal as well as a color one: rising round puffs mean "cooking"; smoke puffs are
 * bigger. With reduced motion the puffs hold still instead of rising.
 * @param props.defs - all heat stations
 * @param props.host - running game
 */
export function HeatPuffs({ defs, host }: { defs: readonly StationDef[]; host: GameHost }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const reduced = usePrefersReducedMotion();
  const count = defs.length * PUFFS_PER_STATION;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, tmpMatrix.makeScale(0, 0, 0));
      mesh.setColorAt(i, STEAM);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    defs.forEach((d, s) => {
      const thing = host.state.stations[d.id]?.thing;
      const burnt = thing?.kind === THING.ingredient && thing.item.cook === COOK.burnt;
      const top = stationTop(d.kind);
      for (let p = 0; p < PUFFS_PER_STATION; p++) {
        const i = s * PUFFS_PER_STATION + p;
        if (!thing) {
          mesh.setMatrixAt(i, tmpMatrix.makeScale(0, 0, 0));
          continue;
        }
        // Each puff loops 0 -> 1: rises, swells, then shrinks away. Offsets stagger the three.
        const phase = reduced ? 0.35 + p * 0.2 : (clock.elapsedTime * 0.7 + p / PUFFS_PER_STATION + s * 0.37) % 1;
        const size = (burnt ? 0.13 : 0.08) * Math.sin(phase * Math.PI);
        tmpPos.set(d.pos.x + Math.sin(phase * 5 + p * 2) * 0.12, top + 0.25 + phase * 0.7, d.pos.y + (p - 1) * 0.12);
        mesh.setMatrixAt(i, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale.setScalar(size)));
        mesh.setColorAt(i, burnt ? SMOKE : STEAM);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  if (count === 0) return null;
  return <instancedMesh ref={ref} args={[puffGeometry, puffMat, count]} frustumCulled={false} raycast={() => null} />;
}
