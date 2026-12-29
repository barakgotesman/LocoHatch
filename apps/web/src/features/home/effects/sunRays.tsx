import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { buildGlowTexture } from '../../../rendering/glow';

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
