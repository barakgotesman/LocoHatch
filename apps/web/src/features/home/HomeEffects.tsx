import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildGlowTexture } from '../../rendering/glow';
import { Baker } from '../map/bake';
import { EYE_Y, GROUND_Y, WATER_DROP, depthK } from './backdropGeo';

/** Sun rays: how many wedges, how wide each is (0..1 of its slot), and the sprite's size as a multiple of the sun radius. */
const RAY_COUNT = 14;
const RAY_WIDTH = 0.34;
const RAY_SCALE = 15;
/** Rays are a hint of light, not a spotlight: colour, opacity and the slow turn in radians per second. */
const RAY_COLOR = '#FFC27A';
const RAY_OPACITY = 0.2;
const RAY_TURN = 0.012;
/** Motes: how many at full quality, the box they drift in (x, y, z around the truck), size, and rise speed in units per second. */
const MOTE_COUNT = 46;
const MOTE_BOX = [13, 9, 7] as const;
const MOTE_Y0 = -3;
const MOTE_Z0 = -1;
const MOTE_SIZE = 0.16;
const MOTE_RISE = 0.07;
const MOTE_SWAY = 0.35;
const MOTE_COLOR = '#FFD9A0';
const MOTE_OPACITY = 0.8;

/**
 * Soft god rays fanning out of the setting sun: one additive sprite whose texture is a ring of
 * tapering wedges. It turns very slowly, so the light seems to breathe. Display only.
 * @param props.sun - where the sun sits in the scene
 * @param props.radius - the sun's radius, which sizes the fan
 * @param props.boost - brightness multiplier (above 1 makes the rays bloom)
 * @param props.reduced - hold still
 */
export function SunRays({ sun, radius, boost, reduced }: { sun: THREE.Vector3; radius: number; boost: number; reduced: boolean }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const slot = (Math.PI * 2) / RAY_COUNT;
      ctx.translate(128, 128);
      for (let i = 0; i < RAY_COUNT; i += 1) {
        ctx.save();
        ctx.rotate(i * slot);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 128, -slot * RAY_WIDTH * 0.5, slot * RAY_WIDTH * 0.5);
        ctx.closePath();
        const fade = ctx.createRadialGradient(0, 0, 8, 0, 0, 128);
        fade.addColorStop(0, 'rgba(255,255,255,0.9)');
        fade.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = fade;
        ctx.fill();
        ctx.restore();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const mat = useMemo(() => new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(RAY_COLOR).multiplyScalar(boost), transparent: true, opacity: RAY_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending }), [tex, boost]);
  useEffect(
    () => () => {
      tex.dispose();
      mat.dispose();
    },
    [tex, mat],
  );
  useFrame(({ clock }) => {
    if (!reduced) mat.rotation = clock.elapsedTime * RAY_TURN;
  });
  const size = radius * RAY_SCALE;
  return <sprite material={mat} position={[sun.x, sun.y, sun.z + 7]} scale={[size, size, 1]} renderOrder={-2} raycast={() => null} />;
}

/**
 * Golden dust motes drifting up through the evening light in front of the seafront: depth and
 * warmth for the price of one draw call. Each mote sways on its own phase and wraps from top to
 * bottom, so nothing ever pops. Display only.
 * @param props.count - scale of the mote count (1 = full; weak phones pass less)
 * @param props.boost - brightness multiplier (above 1 makes them bloom)
 * @param props.reduced - hold still
 */
export function Motes({ count, boost, reduced }: { count: number; boost: number; reduced: boolean }) {
  const n = Math.max(1, Math.round(MOTE_COUNT * count));
  const tex = useMemo(buildGlowTexture, []);
  // Fixed per-mote seeds (a golden-ratio sequence), so the layout is the same on every run.
  const seeds = useMemo(() => Array.from({ length: n }, (_, i) => ({ x: (i * 0.618034) % 1, y: (i * 0.381966 + 0.3) % 1, z: (i * 0.754877) % 1, phase: i * 1.7 })), [n]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, [n]);
  const mat = useMemo(() => new THREE.PointsMaterial({ map: tex, color: new THREE.Color(MOTE_COLOR).multiplyScalar(boost), size: MOTE_SIZE, transparent: true, opacity: MOTE_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [tex, boost]);
  useEffect(
    () => () => {
      tex.dispose();
      geo.dispose();
      mat.dispose();
    },
    [tex, geo, mat],
  );
  useFrame(({ clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    seeds.forEach((s, i) => {
      const rise = (s.y + t * MOTE_RISE * (0.6 + s.z * 0.8)) % 1;
      pos.setXYZ(i, (s.x - 0.5) * MOTE_BOX[0] + Math.sin(t * 0.5 + s.phase) * MOTE_SWAY, MOTE_Y0 + rise * MOTE_BOX[1], MOTE_Z0 + (s.z - 0.5) * MOTE_BOX[2]);
    });
    pos.needsUpdate = true;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} raycast={() => null} />;
}

/** One helicopter's flight: height above the horizon and depth (apparent units, world z), size, speed, direction, pause between passes (s) and where in its cycle it starts (0..1). */
export interface Flight {
  y: number;
  z: number;
  size: number;
  speed: number;
  dir: 1 | -1;
  gap: number;
  start: number;
}
/** Three slow passes at different depths, so they never line up; farther ones are smaller and slower. */
const FLIGHTS: readonly Flight[] = [
  { y: 1.5, z: -70, size: 0.5, speed: 0.9, dir: 1, gap: 9, start: 0.1 },
  { y: 2.6, z: -95, size: 0.38, speed: 0.7, dir: -1, gap: 18, start: 0.55 },
  { y: 3.9, z: -120, size: 0.3, speed: 0.6, dir: 1, gap: 6, start: 0.8 },
];
/** Helicopters stay this far past the screen edge before turning back (apparent units), so they never pop in view. */
const FLIGHT_MARGIN = 2;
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
 * Where a flight is along its route right now, or null while it rests offscreen. The route spans
 * the visible width (plus a margin), so a phone sees the same passes a wide window does.
 * @param flight - route and timing
 * @param t - elapsed seconds
 * @param camera - the scene camera
 * @param size - canvas size
 * @returns the apparent x (at truck depth), or null when out of sight
 */
export function routeX(flight: Flight, t: number, camera: THREE.Camera, size: { width: number; height: number }): number | null {
  const half = camera instanceof THREE.PerspectiveCamera ? Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (size.width / size.height) * 20 : 6;
  const travel = 2 * (half + FLIGHT_MARGIN);
  const period = travel / flight.speed + flight.gap;
  const u = ((t + flight.start * period) % period) * flight.speed;
  return u < travel ? flight.dir * (-(half + FLIGHT_MARGIN) + u) : null;
}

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

/** The motorboat's route: it crosses the sea nearer than the sailboats and much faster, then rests offscreen. */
const SPEEDBOAT: Flight = { y: 0, z: -29, size: 0.8, speed: 1.7, dir: -1, gap: 14, start: 0.35 };
/** Hull colours. */
const BOAT_HULL = '#F6F1E6';
const BOAT_STRIPE = '#E0483B';
const BOAT_NAVY = '#20376B';
const BOAT_GLASS = '#8FD3F4';
const BOAT_SKIN = '#E8B58A';
/** The wake: length behind the stern and half-width in boat units, and its opacity. */
const WAKE_LENGTH = 3.4;
const WAKE_HALF = 0.95;
const WAKE_OPACITY = 0.75;
/** Chop: bow-up pitch (radians), and bounce height and rate. */
const BOAT_PITCH = 0.1;
const BOAT_BOUNCE = 0.03;
const BOAT_BOUNCE_RATE = 7;

/**
 * Paint the wake: two foamy arms spreading from the stern and a bubbly centre trail, all fading
 * out with distance. The stern is at the right edge of the texture.
 * @returns a small canvas texture; the caller disposes it
 */
function buildWakeTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FFFFFF';
    for (const sign of [-1, 1]) {
      // The arm widens as it trails away, so its line gets thicker toward the left.
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.9 - k * 0.25;
        ctx.lineWidth = 9 + k * 7;
        ctx.beginPath();
        ctx.moveTo(w, h / 2 + sign * 4);
        ctx.lineTo(8, h / 2 + sign * (h * 0.46 - k * 5));
        ctx.stroke();
      }
    }
    // Centre churn: a thick short trail of foam.
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(w, h / 2);
    ctx.lineTo(w * 0.35, h / 2);
    ctx.stroke();
    // Fade everything out toward the far (left) end.
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, w, 0);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.7, 'rgba(0,0,0,0.9)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * A speedboat tearing across the sea: white hull with a red stripe, windshield, a driver at the
 * console, an outboard engine, and a long foamy wake. It bounces on the chop and noses up. It
 * crosses the sea in front of the sailboats, which is what makes the water feel alive. Display
 * only; held out under reduced motion.
 */
export function Motorboat() {
  const parts = useMemo(() => {
    const b = new Baker();
    // Hull: a box with a pointed bow, a red stripe and a pale deck.
    b.add(new THREE.BoxGeometry(1.0, 0.16, 0.38), BOAT_HULL, { pos: [0, 0.08, 0] });
    const bow = new THREE.ConeGeometry(0.19, 0.5, 4);
    bow.rotateZ(-Math.PI / 2);
    bow.rotateX(Math.PI / 4);
    b.add(bow, BOAT_HULL, { pos: [0.74, 0.08, 0], scale: [1, 0.85, 1] });
    b.add(new THREE.BoxGeometry(1.02, 0.04, 0.39), BOAT_STRIPE, { pos: [0, 0.12, 0] });
    b.add(new THREE.BoxGeometry(0.9, 0.02, 0.34), '#CDBF9F', { pos: [-0.02, 0.17, 0] });
    // Windshield, console, driver.
    b.add(new THREE.BoxGeometry(0.025, 0.14, 0.3), BOAT_GLASS, { pos: [0.18, 0.26, 0], rot: [0, 0, -0.5] });
    b.add(new THREE.BoxGeometry(0.2, 0.12, 0.22), BOAT_NAVY, { pos: [0.02, 0.24, 0] });
    b.add(new THREE.BoxGeometry(0.1, 0.17, 0.12), '#E0483B', { pos: [-0.22, 0.27, 0] });
    b.add(new THREE.SphereGeometry(0.065, 6, 5), BOAT_SKIN, { pos: [-0.21, 0.4, 0] });
    // Outboard engine on the stern.
    b.add(new THREE.BoxGeometry(0.13, 0.24, 0.1), '#2A2F4A', { pos: [-0.56, 0.15, 0] });
    const wake = new THREE.PlaneGeometry(WAKE_LENGTH, WAKE_HALF * 2);
    wake.rotateX(-Math.PI / 2);
    wake.translate(-0.5 - WAKE_LENGTH / 2, 0.02, 0);
    return { hull: b.build(), wake, tex: buildWakeTexture() };
  }, []);
  const mats = useMemo(
    () => ({
      hull: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }),
      wake: new THREE.MeshBasicMaterial({ map: parts.tex, transparent: true, opacity: WAKE_OPACITY, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    }),
    [parts],
  );
  useEffect(
    () => () => {
      parts.hull.dispose();
      parts.wake.dispose();
      parts.tex.dispose();
      mats.hull.dispose();
      mats.wake.dispose();
    },
    [parts, mats],
  );
  const group = useRef<THREE.Group>(null);
  const hull = useRef<THREE.Group>(null);
  useFrame(({ clock, camera, size }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const x = routeX(SPEEDBOAT, t, camera, size);
    g.visible = x !== null;
    if (x === null) return;
    const k = depthK(SPEEDBOAT.z);
    const s = SPEEDBOAT.size * k;
    g.position.set(x * k, GROUND_Y - WATER_DROP, SPEEDBOAT.z);
    g.scale.set(SPEEDBOAT.dir * s, s, s);
    // The hull slaps the chop (the wake stays on the water): quick small bounces, and the bow rides up.
    if (hull.current) {
      hull.current.position.y = Math.abs(Math.sin(t * BOAT_BOUNCE_RATE)) * BOAT_BOUNCE;
      hull.current.rotation.z = BOAT_PITCH + Math.sin(t * BOAT_BOUNCE_RATE * 0.7) * 0.03;
    }
  });
  return (
    <group ref={group} visible={false}>
      <group ref={hull}>
        <mesh geometry={parts.hull} material={mats.hull} raycast={() => null} frustumCulled={false} />
      </group>
      <mesh geometry={parts.wake} material={mats.wake} raycast={() => null} frustumCulled={false} renderOrder={1} />
    </group>
  );
}

/** The promenade lamps (x in apparent units, matching the lamp placement in backdropGeo). */
const LAMP_X = [-8.5, -5.4, 5.4, 8.5] as const;
const LAMP_Z = -1.7;
/** Each bulb hangs this far to the side of its pole and this high; the lamps face the truck. */
const BULB_SIDE = 0.45;
const BULB_HEIGHT = 2.78;
/** The halo round the bulb and the pool of light on the paving: size (world units), colour and opacity. */
const POOL_SIZE = 4.2;
const HALO_SIZE = 1.5;
const LAMP_LIGHT = '#FFB45E';
const POOL_OPACITY = 0.45;
const HALO_OPACITY = 0.9;

/**
 * The lamps are on: a soft halo round each bulb and a warm pool of light on the paving below it.
 * Four additive sprites and four flat discs; it is what makes the promenade read as evening.
 * Display only.
 * @param props.boost - brightness multiplier (above 1 makes the halos bloom)
 */
export function LampGlows({ boost }: { boost: number }) {
  const tex = useMemo(buildGlowTexture, []);
  const halo = useMemo(() => new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(LAMP_LIGHT).multiplyScalar(boost), transparent: true, opacity: HALO_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending }), [tex, boost]);
  const pool = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, color: LAMP_LIGHT, transparent: true, opacity: POOL_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [tex]);
  const disc = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  useEffect(
    () => () => {
      tex.dispose();
      halo.dispose();
      pool.dispose();
      disc.dispose();
    },
    [tex, halo, pool, disc],
  );
  const k = depthK(LAMP_Z);
  return (
    <>
      {LAMP_X.map((x) => {
        // The lamps right of the truck are turned round, so their bulbs hang toward the truck.
        const bx = (x + (x > 0 ? -BULB_SIDE : BULB_SIDE)) * k;
        return (
          <group key={x}>
            <sprite material={halo} position={[bx, GROUND_Y + BULB_HEIGHT * k, LAMP_Z]} scale={[HALO_SIZE * k, HALO_SIZE * k, 1]} raycast={() => null} />
            <mesh geometry={disc} material={pool} position={[bx, GROUND_Y + 0.07, LAMP_Z + 0.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[POOL_SIZE * k, POOL_SIZE * k * 0.7, 1]} raycast={() => null} renderOrder={1} />
          </group>
        );
      })}
    </>
  );
}
