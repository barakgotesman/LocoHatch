/**
 * Tutorial pictures, made from the very models the kitchen is built from, so what the player is
 * shown is what they will see. One hidden WebGL canvas renders each picture once to an image and
 * is then thrown away; after that the tutorial is plain DOM and costs no GPU work. Three.js is
 * already in the play chunk, which is the only place this is imported from.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import '../../rendering/threeConsole';
import * as THREE from 'three';
import type { CookState } from '@loco/shared';
import { CrateContents, FoodMesh, PlateMesh } from '../../rendering/models/food';
import type { FoodItem } from '../../rendering/models/food';
import { stationModel } from '../../rendering/models/StationModels';
import { stationTop } from '../../rendering/models/stationBuilders';
import { COOK } from '../../rendering/ids';
import { MATERIALS, MAT_KEYS, steelMat } from '../../rendering/materials';
import { ACTIVE_THEME, STATION_COLOR } from '../../rendering/theme';
import { pictureKey } from './frames';
import type { Bit, Load, PictureSpec } from './frames';

/** Side of a rendered picture in pixels: sharp at 3x for the largest slot it is shown in. */
const SIZE = 384;
/** Camera direction: the kitchen's three-quarter view, turned a little to show a side. */
const AZIMUTH = THREE.MathUtils.degToRad(18);
const ELEVATION = THREE.MathUtils.degToRad(36);
/** Half the height a station picture frames, in tiles, and the height it is centred on. */
const STATION_HALF = 0.86;
const STATION_CENTER = 0.56;

/**
 * Where a station's work surface lands in its picture, as a percentage from the top, so the DOM
 * can aim the hand and the flying item at it.
 * @param station - station kind
 * @returns percentage of the picture height
 */
export function surfaceAt(station: string): number {
  return 50 - ((stationTop(station) - STATION_CENTER) * Math.cos(ELEVATION) * 50) / STATION_HALF;
}

/** Finished pictures, kept for the session so a rewatch is instant. */
const cache = new Map<string, string>();

/** A private copy of the steel material: the game's one holds a reflection from another context. */
let pictureSteel: THREE.MeshStandardMaterial | null = null;

/**
 * The material to draw a station slot with.
 * @param slot - material slot
 * @returns a material safe to use in the picture renderer
 */
function slotMaterial(slot: (typeof MAT_KEYS)[number]): THREE.Material {
  if (slot !== 'steel') return MATERIALS[slot];
  if (!pictureSteel) {
    pictureSteel = steelMat.clone();
    pictureSteel.envMap = null;
    // Without reflections metal renders nearly black, so it is made mostly diffuse here.
    pictureSteel.metalness = 0.15;
  }
  return pictureSteel;
}

/** How an illustrated cook state maps to the engine's. */
const COOKS: Record<Bit['cook'], CookState> = { raw: COOK.raw, cooked: COOK.cooked, burnt: COOK.burnt };

/**
 * An illustrated ingredient as the renderer's food item.
 * @param b - the bit
 * @returns the item
 */
function item(b: Bit): FoodItem {
  return { id: b.id, cook: COOKS[b.cook], perfect: false, chopped: b.chopped };
}

/**
 * A plate or loose ingredient.
 * @param props.load - what to draw
 */
function LoadModel({ load }: { load: Load }) {
  return load.kind === 'food' ? <FoodMesh item={item(load.bit)} y={0} shadow={false} /> : <PlateMesh items={load.bits.map(item)} y={0} />;
}

/**
 * One station with whatever is on it. A crate shows its stock instead of a loose item.
 * @param props.station - station kind
 * @param props.on - what sits on it
 */
function StationPicture({ station, on }: { station: string; on: Load | null }) {
  const model = stationModel(station, ACTIVE_THEME);
  const crate = station === 'crate' && on?.kind === 'food';
  return (
    <>
      {MAT_KEYS.map((slot) => {
        const geometry = model.parts[slot];
        return geometry ? <mesh key={slot} geometry={geometry} material={slotMaterial(slot)} /> : null;
      })}
      {model.heat && (
        <mesh geometry={model.heat.geometry}>
          <meshBasicMaterial color={on ? (model.heat.kind === 'grill' ? STATION_COLOR.heatHot : STATION_COLOR.oilHot) : STATION_COLOR.heatIdle} toneMapped={false} />
        </mesh>
      )}
      {crate && on.kind === 'food' && (
        <group position={[0, stationTop(station), 0]}>
          <CrateContents ingredient={on.bit.id} />
        </group>
      )}
      {on && !crate && (
        // A touch larger than life, so the food reads at thumbnail size.
        <group position={[0, stationTop(station), station === 'plateRack' ? 0.2 : 0]} scale={1.25}>
          <LoadModel load={on} />
        </group>
      )}
    </>
  );
}

/**
 * Photograph each spec in turn with one renderer, then report back. Children are committed
 * before this effect runs, so every group is already populated.
 * @param props.specs - pictures still missing
 * @param props.onDone - called once all are cached
 */
function Shoot({ specs, onDone }: { specs: PictureSpec[]; onDone: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const groups = useRef<(THREE.Group | null)[]>([]);

  useEffect(() => {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    const view = new THREE.Vector3(Math.sin(AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(AZIMUTH) * Math.cos(ELEVATION));
    gl.setSize(SIZE, SIZE, false);
    specs.forEach((spec, i) => {
      groups.current.forEach((g, j) => {
        if (g) g.visible = i === j;
      });
      const group = groups.current[i];
      if (!group) return;
      const center = new THREE.Vector3(0, STATION_CENTER, 0);
      let half = STATION_HALF;
      if (spec.kind === 'load') {
        // Loose things are framed tightly, so a slice of cheese is as legible as a whole bun.
        group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(group);
        box.getCenter(center);
        const size = box.getSize(new THREE.Vector3());
        half = Math.max(size.x, size.z, size.y) * 0.6;
      }
      camera.left = camera.bottom = -half;
      camera.right = camera.top = half;
      camera.position.copy(view).multiplyScalar(10).add(center);
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      gl.render(scene, camera);
      cache.set(pictureKey(spec), gl.domElement.toDataURL());
    });
    onDone();
  }, [gl, scene, specs, onDone]);

  return (
    <>
      {specs.map((spec, i) => (
        <group
          key={pictureKey(spec)}
          ref={(g) => {
            groups.current[i] = g;
          }}
        >
          {spec.kind === 'station' ? <StationPicture station={spec.station} on={spec.on} /> : <LoadModel load={spec.load} />}
        </group>
      ))}
    </>
  );
}

/**
 * Get images for a set of pictures, rendering the missing ones off screen.
 * @param specs - every picture the caller may show
 * @returns a lookup (undefined while still rendering) and the hidden renderer to mount
 */
export function usePictures(specs: PictureSpec[]): { picture: (spec: PictureSpec) => string | undefined; renderer: React.ReactNode } {
  const [version, setVersion] = useState(0);
  // Recomputed after each render pass, so the canvas unmounts as soon as nothing is missing.
  const missing = useMemo(() => {
    const byKey = new Map(specs.map((s) => [pictureKey(s), s]));
    return [...byKey].filter(([key]) => !cache.has(key)).map(([, s]) => s);
  }, [specs, version]);
  const done = useRef(() => setVersion((v) => v + 1));
  useLayoutEffect(() => {
    done.current = () => setVersion((v) => v + 1);
  }, []);

  const light = ACTIVE_THEME.light;
  const renderer =
    missing.length > 0 ? (
      <div aria-hidden style={{ position: 'fixed', left: -SIZE * 2, top: 0, width: SIZE, height: SIZE, pointerEvents: 'none' }}>
        <Canvas flat frameloop="never" dpr={1} gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}>
          <hemisphereLight args={[light.hemiSky, light.hemiGround, light.hemiIntensity * 1.15]} />
          <directionalLight color={light.sun} intensity={light.sunIntensity} position={[2, 5, 3]} />
          <Shoot specs={missing} onDone={done.current} />
        </Canvas>
      </div>
    ) : null;

  return { picture: (spec) => cache.get(pictureKey(spec)), renderer };
}
