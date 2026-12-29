import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { lampMat, steelMat } from '../materials';
import { usePrefersReducedMotion } from '../motion';
import { QUALITY, deviceQuality } from '../quality';
import { ACTIVE_THEME } from '../theme';
import type { Theme } from '../theme';

/** Distance in front of the camera where the vignette plane sits (any value inside near/far). */
const VIGNETTE_DIST = 1;

/**
 * Soft purple-tinted vignette: a transparent plane glued in front of the camera, darker towards
 * the corners. It focuses the eye on the kitchen and tints the frame (never black). One cheap
 * draw call; it ignores depth and taps.
 * @param props.tint - edge color (the theme's shadow tint)
 */
function Vignette({ tint }: { tint: string }) {
  const { camera, size } = useThree();
  const mesh = useRef<THREE.Mesh>(null);
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 34, 64, 64, 92);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(255,255,255,0.9)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  }, []);
  // Follow the camera every frame; the plane is scaled to exactly cover the view.
  useFrame(() => {
    const m = mesh.current;
    if (!m || !(camera instanceof THREE.PerspectiveCamera)) return;
    const h = 2 * Math.tan((camera.fov * Math.PI) / 360) * VIGNETTE_DIST;
    m.position.copy(camera.position).add(new THREE.Vector3(0, 0, -VIGNETTE_DIST).applyQuaternion(camera.quaternion));
    m.quaternion.copy(camera.quaternion);
    m.scale.set(h * (size.width / size.height), h, 1);
  });
  return (
    <mesh ref={mesh} renderOrder={999} raycast={() => null} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} color={tint} transparent opacity={0.34} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * Diorama lighting from the spec: one sun with soft shadows, a sky/ground fill, warm bulbs in the
 * truck, and soft environment reflections so steel reads as steel. The environment is generated
 * procedurally (RoomEnvironment through PMREM) once, so no HDR file is downloaded.
 * @param props.theme - active theme
 * @param props.center - world point the sun and its shadow frustum are centred on
 * @param props.halfSize - half extent of the shadow frustum (covers the truck, not the world)
 * @param props.sunOffset - where the sun sits relative to the centre; a low sun casts long shadows
 */
export function Lighting({ theme, center, halfSize, sunOffset = [-4.5, 9, 3.5] }: { theme: Theme; center: [number, number, number]; halfSize: [number, number]; sunOffset?: [number, number, number] }) {
  const { gl } = useThree();
  const target = useMemo(() => new THREE.Object3D(), []);
  const l = theme.light;

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // Only steel samples the environment. As scene.environment every pixel of every material
    // would pay for the lookup, which halved the frame rate on software GL; matte paint and food
    // barely show reflections anyway.
    steelMat.envMap = env;
    steelMat.envMapIntensity = l.envIntensity;
    steelMat.needsUpdate = true;
    pmrem.dispose();
    return () => {
      steelMat.envMap = null;
      steelMat.needsUpdate = true;
      env.dispose();
    };
  }, [gl, l.envIntensity]);

  const reduced = usePrefersReducedMotion();
  const lampBoost = QUALITY[deviceQuality()].lampBoost;
  // Warm bulbs breathe a little (a slow double sine, never a hard blink). Held still when the
  // player prefers reduced motion.
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = reduced ? 1 : 0.94 + 0.06 * Math.sin(t * 2.3) * Math.sin(t * 0.7 + 1);
    lampMat.color.setScalar(k * lampBoost);
  });
  const [cx, cy, cz] = center;
  const [hx, hz] = halfSize;
  const quality = QUALITY[deviceQuality()];
  return (
    <>
      <Vignette tint={theme.shadowTint} />
      <hemisphereLight args={[l.hemiSky, l.hemiGround, l.hemiIntensity]} />
      <primitive object={target} position={center} />
      <directionalLight
        // Low and to the front-left: long enough shadows to give stations and chefs volume.
        position={[cx + sunOffset[0], cy + sunOffset[1], cz + sunOffset[2]]}
        target={target}
        intensity={l.sunIntensity}
        color={l.sun}
        castShadow
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        // Softens the edge (PCF filter radius, in shadow map texels).
        shadow-radius={3}
        shadow-camera-left={-hx}
        shadow-camera-right={hx}
        shadow-camera-top={hz}
        shadow-camera-bottom={-hz}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      {/* Rim light from behind, no shadow: cool edges against the warm key. */}
      {quality.rimLight && <directionalLight position={[cx + 6, cy + 4, cz - 8]} target={target} intensity={l.rimIntensity} color={l.rim} />}
      {l.bulbIntensity > 0 && (
        <>
          <pointLight position={[cx, 2.2, cz - 2]} intensity={l.bulbIntensity} color={l.bulb} distance={9} />
          <pointLight position={[cx, 2.2, cz + 2]} intensity={l.bulbIntensity * 0.8} color={l.bulb} distance={9} />
        </>
      )}
    </>
  );
}

/**
 * The daytime sun and sky used in the kitchen, without shadows: for the small canvases outside the
 * kitchen (home screen, lobby chefs).
 */
export function ModelLights() {
  const l = ACTIVE_THEME.light;
  return (
    <>
      <hemisphereLight args={[l.hemiSky, l.hemiGround, l.hemiIntensity]} />
      <directionalLight position={[-1.6, 11, 4.5]} intensity={l.sunIntensity} color={l.sun} />
    </>
  );
}
