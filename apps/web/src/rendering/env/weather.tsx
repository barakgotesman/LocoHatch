import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { WeatherKind } from '@loco/shared';
import { decoRandom } from '../models/build';
import { usePrefersReducedMotion } from '../motion';
import { QUALITY, deviceQuality } from '../quality';
import type { EnvLayout } from './layout';

/**
 * Weather and floating particles (rain, leaves, fireflies, dust), one InstancedMesh per level,
 * so any amount of weather is a single draw call. Purely decorative: positions come from a
 * seeded sequence (never the game RNG, never Math.random), nothing here is touched by taps, and
 * under reduced motion the particles are laid out once and held still.
 */

/** Height of the particle volume above the floor. */
const HEIGHT = { rain: 9, leaves: 6, fireflies: 2.4, dust: 4, none: 1 } as const;

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

/** Shape and look of one weather kind. */
interface Look {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/**
 * Build the shared geometry and material of a weather kind.
 * @param kind - weather kind
 * @returns geometry and material
 */
function look(kind: Exclude<WeatherKind, 'none'>): Look {
  switch (kind) {
    case 'rain':
      return { geometry: new THREE.BoxGeometry(0.02, 0.55, 0.02), material: new THREE.MeshBasicMaterial({ color: '#C4D6F7', transparent: true, opacity: 0.65, depthWrite: false }) };
    case 'leaves':
      return { geometry: new THREE.PlaneGeometry(0.17, 0.11), material: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) };
    case 'fireflies':
      return { geometry: new THREE.SphereGeometry(0.05, 5, 4), material: new THREE.MeshBasicMaterial({ color: '#E8FF8A', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }) };
    case 'dust':
      return { geometry: new THREE.SphereGeometry(0.035, 5, 4), material: new THREE.MeshBasicMaterial({ color: '#FFF6D8', transparent: true, opacity: 0.55, depthWrite: false }) };
  }
}

const LEAF_COLORS = ['#E8852B', '#F2B82E', '#C9482E', '#9DBE55'];

/**
 * Weather particles filling the view around the truck.
 * @param props.kind - which weather; 'none' draws nothing
 * @param props.count - particle count on a capable phone (scaled down on weak devices)
 * @param props.lay - street layout, to size the volume around the truck
 * @param props.seed - decoration seed
 */
export function Weather({ kind, count, lay, seed }: { kind: WeatherKind; count: number; lay: EnvLayout; seed: number }) {
  const reduced = usePrefersReducedMotion();
  const n = Math.round(count * QUALITY[deviceQuality()].weather);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const shape = useMemo(() => (kind === 'none' ? null : look(kind)), [kind]);
  // Per-particle base position and a phase, from the seeded sequence.
  const base = useMemo(() => {
    const rnd = decoRandom(seed + 101);
    const a = new Float32Array(n * 4);
    const h = HEIGHT[kind];
    for (let i = 0; i < n; i++) {
      a[i * 4] = lay.cx + (rnd() - 0.5) * 16;
      a[i * 4 + 1] = rnd() * h;
      a[i * 4 + 2] = -6 + rnd() * 18;
      a[i * 4 + 3] = rnd() * Math.PI * 2;
    }
    return a;
  }, [n, kind, lay.cx, seed]);

  /**
   * Write every particle for time t.
   * @param t - seconds
   */
  const place = (t: number) => {
    const m = mesh.current;
    if (!m || kind === 'none') return;
    const h = HEIGHT[kind];
    for (let i = 0; i < n; i++) {
      const bx = base[i * 4]!;
      const by = base[i * 4 + 1]!;
      const bz = base[i * 4 + 2]!;
      const ph = base[i * 4 + 3]!;
      let x: number;
      let y: number;
      let z = bz;
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      if (kind === 'rain') {
        y = (((by - t * 12) % h) + h) % h;
        x = bx + (h - y) * 0.1;
        dummy.rotation.z = 0.1;
      } else if (kind === 'leaves') {
        y = (((by - t * 0.7) % h) + h) % h;
        // A breeze: leaves sway sideways as they sink and swing in and out of depth.
        x = bx + Math.sin(t * 0.9 + ph) * 0.9;
        z = bz + Math.cos(t * 0.7 + ph) * 0.4;
        dummy.rotation.set(t * 1.3 + ph, t * 0.8, t * 1.7 + ph);
      } else if (kind === 'fireflies') {
        x = bx + Math.sin(t * 0.35 + ph) * 1.1;
        y = 0.5 + ((Math.sin(t * 0.5 + ph * 2) + 1) / 2) * (h - 0.5);
        z = bz + Math.cos(t * 0.3 + ph) * 1.1;
        // Slow blink: grows and shrinks through zero, never a hard flash.
        dummy.scale.setScalar(0.35 + 0.65 * ((Math.sin(t * 1.4 + ph * 3) + 1) / 2));
      } else {
        y = (((by + t * 0.12) % h) + h) % h;
        x = bx + Math.sin(t * 0.25 + ph) * 0.5;
        z = bz + Math.cos(t * 0.2 + ph) * 0.5;
      }
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    if (kind === 'leaves') {
      for (let i = 0; i < n; i++) m.setColorAt(i, tmpColor.set(LEAF_COLORS[i % LEAF_COLORS.length]!));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    // Held-still frame for reduced motion, and the first frame for everyone.
    place(reduced ? 3 : 0);
  }, [kind, n, reduced]);

  useFrame(({ clock }) => {
    if (!reduced) place(clock.elapsedTime);
  });

  if (!shape || n === 0) return null;
  return <instancedMesh key={`${kind}-${n}`} ref={mesh} args={[shape.geometry, shape.material, n]} frustumCulled={false} raycast={() => null} />;
}
