import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MotionModelBuilder as Baker } from '../../../rendering/models/build';
import { GROUND_Y, WATER_DROP, depthK } from '../backdropGeo';
import { routeX } from './flights';
import type { Flight } from './flights';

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
