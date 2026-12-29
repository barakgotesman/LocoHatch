import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MotionModelBuilder as Baker } from '../../../rendering/models/build';
import { EYE_Y, depthK } from '../backdropGeo';
import { FLIGHT_MARGIN } from './flights';
import type { Flight } from './flights';

/** Three slow passes at different depths, so they never line up; farther ones are smaller and slower. */
const FLIGHTS: readonly Flight[] = [
  { y: 1.5, z: -70, size: 0.5, speed: 0.9, dir: 1, gap: 9, start: 0.1 },
  { y: 2.6, z: -95, size: 0.38, speed: 0.7, dir: -1, gap: 18, start: 0.55 },
  { y: 3.9, z: -120, size: 0.3, speed: 0.6, dir: 1, gap: 6, start: 0.8 },
];
/** Rotor spin (radians per second), nav-light flash rate (Hz), hover bob (apparent units) and forward lean (radians). */
const ROTOR_SPIN = 24;
const BEACON_HZ = 0.9;
const BOB = 0.05;
const LEAN = 0.09;
const HELI_COLOR = '#3B3254';
const BEACON_COLOR = '#FF3B30';

/**
 * Silhouette helicopters crossing the dusk sky: a body, tail boom and fin in one mesh, a spinning
 * rotor with a faint blur disc, and a flashing red beacon that blooms. They fly on a slow loop with
 * a pause offscreen, scaled to the window so they are seen on a phone as well as a wide screen.
 * Display only; held out under reduced motion (a frozen rotor would look broken).
 * @param props.count - scale of how many fly (1 = all)
 * @param props.boost - beacon brightness (above 1 blooms)
 */
export function Helicopters({ count, boost }: { count: number; boost: number }) {
  const geo = useMemo(() => {
    const body = new Baker();
    body.add(new THREE.SphereGeometry(0.5, 8, 6), HELI_COLOR, { scale: [1, 0.62, 0.62] });
    body.add(new THREE.BoxGeometry(1.1, 0.09, 0.09), HELI_COLOR, { pos: [-0.9, 0.08, 0] });
    body.add(new THREE.BoxGeometry(0.08, 0.3, 0.04), HELI_COLOR, { pos: [-1.42, 0.2, 0] });
    body.add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5), HELI_COLOR, { pos: [0, 0.38, 0] });
    body.add(new THREE.BoxGeometry(0.8, 0.03, 0.03), HELI_COLOR, { pos: [0, -0.34, 0.2] });
    body.add(new THREE.BoxGeometry(0.8, 0.03, 0.03), HELI_COLOR, { pos: [0, -0.34, -0.2] });
    const blades = new Baker();
    blades.add(new THREE.BoxGeometry(2.6, 0.02, 0.07), HELI_COLOR, {});
    blades.add(new THREE.BoxGeometry(0.07, 0.02, 2.6), HELI_COLOR, {});
    return { body: body.build(), blades: blades.build(), disc: new THREE.CircleGeometry(1.3, 20), beacon: new THREE.SphereGeometry(0.07, 6, 4) };
  }, []);
  const mats = useMemo(
    () => ({
      body: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      disc: new THREE.MeshBasicMaterial({ color: HELI_COLOR, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
      beacon: new THREE.MeshBasicMaterial({ color: new THREE.Color(BEACON_COLOR).multiplyScalar(boost), toneMapped: false }),
    }),
    [boost],
  );
  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geo, mats],
  );
  const flights = FLIGHTS.slice(0, Math.max(1, Math.round(FLIGHTS.length * count)));
  return (
    <>
      {flights.map((f, i) => (
        <Heli key={i} flight={f} geo={geo} mats={mats} />
      ))}
    </>
  );
}

/**
 * One helicopter on its loop.
 * @param props.flight - its route and timing
 * @param props.geo - shared geometry
 * @param props.mats - shared materials
 */
function Heli({ flight, geo, mats }: { flight: Flight; geo: { body: THREE.BufferGeometry; blades: THREE.BufferGeometry; disc: THREE.BufferGeometry; beacon: THREE.BufferGeometry }; mats: { body: THREE.Material; disc: THREE.Material; beacon: THREE.MeshBasicMaterial } }) {
  const group = useRef<THREE.Group>(null);
  const rotor = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Mesh>(null);
  useFrame(({ clock, camera, size }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    // The visible half-width in apparent units (at the truck's depth), so the route fits any window shape.
    const half = camera instanceof THREE.PerspectiveCamera ? Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (size.width / size.height) * 20 : 6;
    const travel = 2 * (half + FLIGHT_MARGIN);
    const period = travel / flight.speed + flight.gap;
    const u = ((t + flight.start * period) % period) * flight.speed;
    g.visible = u < travel;
    if (!g.visible) return;
    const k = depthK(flight.z);
    const s = flight.size * k;
    const xApp = flight.dir * (-(half + FLIGHT_MARGIN) + u);
    g.position.set(xApp * k, EYE_Y + (flight.y + Math.sin(t * 1.7 + flight.start * 9) * BOB) * k, flight.z);
    g.scale.set(flight.dir * s, s, s);
    g.rotation.z = -LEAN;
    if (rotor.current) rotor.current.rotation.y = t * ROTOR_SPIN;
    if (beacon.current) beacon.current.visible = Math.sin(t * Math.PI * 2 * BEACON_HZ + flight.start * 9) > 0.55;
  });
  return (
    <group ref={group} visible={false}>
      <mesh geometry={geo.body} material={mats.body} raycast={() => null} frustumCulled={false} />
      <group ref={rotor} position={[0, 0.5, 0]}>
        <mesh geometry={geo.blades} material={mats.body} raycast={() => null} frustumCulled={false} />
      </group>
      <mesh geometry={geo.disc} material={mats.disc} position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null} frustumCulled={false} />
      <mesh ref={beacon} geometry={geo.beacon} material={mats.beacon} position={[-1.4, 0.4, 0]} raycast={() => null} />
    </group>
  );
}
