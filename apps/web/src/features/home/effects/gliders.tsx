import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MotionModelBuilder as Baker } from '../../../rendering/models/build';
import { EYE_Y, depthK } from '../backdropGeo';
import { routeX } from './flights';
import type { Flight } from './flights';

/** A hang glider's route plus its two wing colours. */
interface GliderFlight extends Flight {
  wingA: string;
  wingB: string;
}
/** Slow, high and colourful: they ride the evening air above the sea, farther ones smaller. */
const GLIDERS: readonly GliderFlight[] = [
  { y: 2.0, z: -62, size: 0.5, speed: 0.45, dir: -1, gap: 5, start: 0.2, wingA: '#F26B3A', wingB: '#FFF1DC' },
  { y: 3.1, z: -85, size: 0.4, speed: 0.38, dir: 1, gap: 10, start: 0.6, wingA: '#1FA3A0', wingB: '#F2C230' },
  { y: 1.2, z: -105, size: 0.32, speed: 0.34, dir: -1, gap: 14, start: 0.9, wingA: '#E86A9A', wingB: '#2C6FB7' },
];
/** The wing is tilted toward the camera so its triangle reads from the side; this is how far it rolls (radians) and how fast it sways. */
const WING_TILT = 1.05;
const GLIDER_SWAY = 0.55;
const GLIDER_BOB = 0.12;
const PILOT_COLOR = '#2A2F4A';
const HELMET_COLOR = '#F26B3A';


/**
 * Hang gliders drifting across the sky: a two-tone delta wing with a pilot hanging under it on an
 * A-frame. Each sways and bobs on its own clock. Display only; held out under reduced motion.
 * @param props.count - scale of how many fly (1 = all)
 */
export function Gliders({ count }: { count: number }) {
  const flights = GLIDERS.slice(0, Math.max(1, Math.round(GLIDERS.length * count)));
  const parts = useMemo(
    () =>
      flights.map((f) => {
        const wing = (a: [number, number], b: [number, number], c: [number, number]): THREE.ShapeGeometry => {
          const shape = new THREE.Shape();
          shape.moveTo(...a);
          shape.lineTo(...b);
          shape.lineTo(...c);
          return new THREE.ShapeGeometry(shape);
        };
        const w = new Baker();
        // Nose at +x, tips swept back; two halves in two colours with a dark keel between them.
        w.add(wing([0.9, 0], [-0.6, 1.15], [-0.6, 0]), f.wingA, {});
        w.add(wing([0.9, 0], [-0.6, 0], [-0.6, -1.15]), f.wingB, {});
        w.add(new THREE.BoxGeometry(1.5, 0.025, 0.025), PILOT_COLOR, { pos: [0.15, 0, 0.01] });
        const p = new Baker();
        // A-frame down to the pilot, then the pilot: torso, head with a helmet, legs trailing back.
        p.add(new THREE.BoxGeometry(0.02, 0.8, 0.02), PILOT_COLOR, { pos: [0.12, -0.4, 0.1], rot: [0, 0, 0.18] });
        p.add(new THREE.BoxGeometry(0.02, 0.8, 0.02), PILOT_COLOR, { pos: [-0.12, -0.4, 0.1], rot: [0, 0, -0.18] });
        p.add(new THREE.BoxGeometry(0.14, 0.34, 0.1), PILOT_COLOR, { pos: [0, -0.92, 0.1], rot: [0, 0, 0.2] });
        p.add(new THREE.SphereGeometry(0.075, 6, 5), HELMET_COLOR, { pos: [0.06, -0.7, 0.1] });
        p.add(new THREE.BoxGeometry(0.34, 0.07, 0.08), PILOT_COLOR, { pos: [-0.12, -1.12, 0.1], rot: [0, 0, 0.25] });
        return { wing: w.build(), pilot: p.build() };
      }),
    [flights],
  );
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), []);
  useEffect(
    () => () => {
      parts.forEach((p) => {
        p.wing.dispose();
        p.pilot.dispose();
      });
      mat.dispose();
    },
    [parts, mat],
  );
  return (
    <>
      {flights.map((f, i) => (
        <Glider key={i} flight={f} wing={parts[i]!.wing} pilot={parts[i]!.pilot} mat={mat} />
      ))}
    </>
  );
}

/**
 * One hang glider on its route.
 * @param props.flight - route, timing and colours
 * @param props.wing - wing geometry
 * @param props.pilot - pilot and frame geometry
 * @param props.mat - shared material
 */
function Glider({ flight, wing, pilot, mat }: { flight: GliderFlight; wing: THREE.BufferGeometry; pilot: THREE.BufferGeometry; mat: THREE.Material }) {
  const group = useRef<THREE.Group>(null);
  const roll = useRef<THREE.Group>(null);
  useFrame(({ clock, camera, size }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const x = routeX(flight, t, camera, size);
    g.visible = x !== null;
    if (x === null) return;
    const k = depthK(flight.z);
    const s = flight.size * k;
    g.position.set(x * k, EYE_Y + (flight.y + Math.sin(t * 0.8 + flight.start * 11) * GLIDER_BOB) * k, flight.z);
    g.scale.set(flight.dir * s, s, s);
    // The whole glider banks gently as it carves through the air; the pilot swings a little under the wing.
    if (roll.current) roll.current.rotation.set(WING_TILT + Math.sin(t * 0.6 + flight.start * 7) * 0.12, 0, Math.sin(t * 0.9 + flight.start * 5) * 0.08 - 0.05);
    g.rotation.z = Math.sin(t * GLIDER_SWAY + flight.start * 13) * 0.05;
  });
  return (
    <group ref={group} visible={false}>
      <group ref={roll}>
        <mesh geometry={wing} material={mat} raycast={() => null} frustumCulled={false} />
      </group>
      <mesh geometry={pilot} material={mat} raycast={() => null} frustumCulled={false} />
    </group>
  );
}
