import { Canvas, useFrame, useThree } from '@react-three/fiber';
import '../../rendering/threeConsole';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { COOK } from '../../rendering/ids';
import { DishModel, FriesModel, ModelLights } from '../../rendering/models/showcase';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { buildHeroTruck } from './heroTruck';
import { buildLogoLine } from './logo3d';

/**
 * The 3D title screen, laid over the 2D poster: the Loco Hatch logo as bevelled letters up in the
 * sky, and the food truck parked where the poster's drawn truck used to stand, with food floating
 * around it. The poster is scaled by the window's height, so this is too: the same composition on
 * a tall phone and on a wide desktop window.
 */

const FOV = 30;
const NAVY = '#1D2B4F';
const CORAL = '#F26B3A';
/** Width of each logo line in scene units. */
const LOGO_WIDTH = 4.1;
/** Where the logo's two lines sit, bottom line at y = 0. */
const LOGO_LINE_Y = [1.2, 0] as const;
/** Half the logo's height: the logo group is shifted down by this so its middle is its origin. */
const LOGO_HALF_HEIGHT = 1.1;
/** Scene half-height that always fits: sets the zoom, so everything scales with window height. */
const HALF_HEIGHT = 5.4;
/** Scene half-width that must also fit (the logo and truck), which matters on very narrow windows. */
const HALF_WIDTH = 2.6;
/**
 * Where things stand, as scene coordinates. They match the poster's drawing, which is bottom-anchored
 * and 76% of the window tall: the promenade where the truck stops is about 79% down the window.
 */
const LOGO_POS: [number, number] = [0, 3.1];
const TRUCK_GROUND_Y = -3.05;

/**
 * Back the camera off until the logo and truck fit the window, whatever its shape.
 */
function CameraFit() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    const t = Math.tan((FOV * Math.PI) / 360);
    const dist = Math.max(HALF_WIDTH / (t * aspect), HALF_HEIGHT / t);
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/**
 * The letters. Sways a little and leans toward the pointer.
 * @param props.reduced - hold still
 */
function Logo({ reduced }: { reduced: boolean }) {
  const lines = useMemo(() => [buildLogoLine('LOCO', LOGO_WIDTH), buildLogoLine('HATCH', LOGO_WIDTH)], []);
  const materials = useMemo(
    () => [new THREE.MeshStandardMaterial({ color: NAVY, emissive: NAVY, emissiveIntensity: 0.45, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: CORAL, roughness: 0.7 })],
    [],
  );
  const group = useRef<THREE.Group>(null);
  useEffect(() => () => lines.forEach((l) => l.dispose()), [lines]);
  useFrame(({ clock, pointer }) => {
    const g = group.current;
    if (!g || reduced) return;
    g.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.1 + pointer.x * 0.16;
    g.rotation.x = -pointer.y * 0.08;
  });
  return (
    <group ref={group}>
      <group position={[-LOGO_WIDTH / 2, -LOGO_HALF_HEIGHT, 0]}>
        {lines.map((geometry, i) => (
          <mesh key={i} geometry={geometry} material={materials} position={[0, LOGO_LINE_Y[i]!, 0]} />
        ))}
      </group>
    </group>
  );
}

/**
 * The truck turning gently on the promenade, a soft shadow under it, food floating around it.
 * @param props.reduced - hold still
 */
function TruckStand({ reduced }: { reduced: boolean }) {
  const truckGeo = useMemo(buildHeroTruck, []);
  const truckMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.05 }), []);
  const truck = useRef<THREE.Group>(null);
  const burger = useRef<THREE.Group>(null);
  const fries = useRef<THREE.Group>(null);
  useEffect(() => () => truckGeo.dispose(), [truckGeo]);
  useFrame(({ clock, pointer }) => {
    if (reduced) return;
    const t = clock.elapsedTime;
    // Faces left-front by default so the serving hatch shows; the pointer nudges it.
    if (truck.current) {
      truck.current.rotation.y = -0.75 + Math.sin(t * 0.45) * 0.22 + pointer.x * 0.35;
      truck.current.position.y = Math.abs(Math.sin(t * 1.6)) * 0.02;
    }
    if (burger.current) {
      burger.current.position.y = 2.6 + Math.sin(t * 1.2) * 0.16;
      burger.current.rotation.y = t * 0.6;
    }
    if (fries.current) {
      fries.current.position.y = 2.3 + Math.sin(t * 1.2 + 2) * 0.16;
      fries.current.rotation.y = -t * 0.5;
    }
  });
  return (
    <group>
      {/* Soft shadow on the promenade. */}
      <mesh position={[0, 0.02, -0.1]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.9, 1.15, 1]}>
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial color={NAVY} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <group ref={truck} position={[0, 0, 0]} rotation={[0, -0.75, 0]}>
        <mesh geometry={truckGeo} material={truckMat} />
      </group>
      <group ref={burger} position={[-1.7, 2.6, 1.2]} scale={1.5}>
        <DishModel
          items={[
            { id: 'patty', cook: COOK.cooked },
            { id: 'cheese' },
            { id: 'lettuce', chopped: true },
            { id: 'tomato', chopped: true },
            { id: 'bun' },
          ]}
        />
      </group>
      <group ref={fries} position={[1.8, 2.3, 1.3]} scale={1.6}>
        <FriesModel cook={COOK.cooked} />
      </group>
    </group>
  );
}

/**
 * The whole scene, transparent so the poster shows through.
 * @param props.onReady - called once the first frame can be drawn
 */
function Stage({ onReady }: { onReady: () => void }) {
  const reduced = usePrefersReducedMotion();
  useEffect(onReady, [onReady]);
  return (
    <>
      <ModelLights />
      {/* The logo faces the camera, and the sun is high: add a soft light from the front. */}
      <directionalLight position={[1.5, 2, 9]} intensity={1} color="#FFF1DC" />
      <CameraFit />
      <group position={[LOGO_POS[0], LOGO_POS[1], 0]}>
        <Logo reduced={reduced} />
      </group>
      {/* Tilted a little toward the camera so the truck's roof shows. */}
      <group position={[0, TRUCK_GROUND_Y, 0]} rotation={[0.18, 0, 0]} scale={0.92}>
        <TruckStand reduced={reduced} />
      </group>
    </>
  );
}

/**
 * Title-screen canvas. Lazy-loaded by the home screen, so three.js stays out of the first paint.
 * @param props.onReady - called when the scene has started drawing
 */
export default function HomeScene({ onReady }: { onReady: () => void }) {
  return (
    <Canvas flat dpr={[1, 1.5]} camera={{ fov: FOV, near: 0.1, far: 80 }} gl={{ alpha: true, antialias: true }} className="!absolute inset-0" aria-hidden>
      <Stage onReady={onReady} />
    </Canvas>
  );
}
