import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { steelMat } from '../materials';
import type { Theme } from '../theme';

/**
 * Diorama lighting from the spec: one sun with soft shadows, a sky/ground fill, warm bulbs in the
 * truck, and soft environment reflections so steel reads as steel. The environment is generated
 * procedurally (RoomEnvironment through PMREM) once, so no HDR file is downloaded.
 * @param props.theme - active theme
 * @param props.center - world point the sun and its shadow frustum are centred on
 * @param props.halfSize - half extent of the shadow frustum (covers the truck, not the world)
 */
export function Lighting({ theme, center, halfSize }: { theme: Theme; center: [number, number, number]; halfSize: [number, number] }) {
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

  const [cx, cy, cz] = center;
  const [hx, hz] = halfSize;
  return (
    <>
      <hemisphereLight args={[l.hemiSky, l.hemiGround, l.hemiIntensity]} />
      <primitive object={target} position={center} />
      <directionalLight
        position={[cx - 1.6, cy + 11, cz + 4.5]}
        target={target}
        intensity={l.sunIntensity}
        color={l.sun}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-hx}
        shadow-camera-right={hx}
        shadow-camera-top={hz}
        shadow-camera-bottom={-hz}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      {l.bulbIntensity > 0 && (
        <>
          <pointLight position={[cx, 2.2, cz - 2]} intensity={l.bulbIntensity} color={l.bulb} distance={9} />
          <pointLight position={[cx, 2.2, cz + 2]} intensity={l.bulbIntensity * 0.8} color={l.bulb} distance={9} />
        </>
      )}
    </>
  );
}
