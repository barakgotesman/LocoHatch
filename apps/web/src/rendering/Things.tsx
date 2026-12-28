import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { cookOf, getIngredient, stepsOf, MACHINES, matchesInputs, SINK, TICKS_PER_SEC } from '@loco/shared';
import type { IngredientItem, MachineStationKind, Thing } from '@loco/shared';
import { THING } from './ids';
import { FoodMesh, PlateMesh, foodHeight } from './models/food';
import { usePrefersReducedMotion } from './motion';
import type { FoodItem } from './models/food';

/**
 * Public food API used by Scene. The models themselves live in `models/food.tsx`; this file
 * keeps the original exports stable so call sites do not change when the art does.
 */

/**
 * One ingredient. Every state change also changes the shape (see models/food.tsx), so state never
 * depends on color alone. Unknown ids render a fallback instead of throwing.
 * @param props.item - the ingredient
 * @param props.y - height of its base
 */
export function IngredientMesh({ item, y }: { item: FoodItem; y: number }) {
  return <FoodMesh item={item} y={y} />;
}

/**
 * Height one ingredient adds to a stack.
 * @param item - the ingredient
 * @returns height in tile units
 */
export function itemHeight(item: FoodItem): number {
  return foodHeight(item);
}

/**
 * A loose ingredient or a plate with its contents, drawn at the origin of its parent group.
 * @param props.thing - what to draw
 * @param props.y - base height
 */
export function ThingMesh({ thing, y = 0 }: { thing: Thing; y?: number }) {
  if (thing.kind === THING.ingredient) return <FoodMesh item={thing.item} y={y} />;
  return <PlateMesh items={thing.items} y={y} />;
}

// Progress bars reuse one unit box and scale it, instead of building a new geometry every tick
// (a JSX geometry whose args change is rebuilt and re-uploaded on each change).
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const barBackMat = new THREE.MeshBasicMaterial({ color: '#10101c' });
const barTickMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const BAR_COLORS = {
  cooking: new THREE.MeshBasicMaterial({ color: '#4DD0E1' }),
  done: new THREE.MeshBasicMaterial({ color: '#FFD23F' }),
  late: new THREE.MeshBasicMaterial({ color: '#FF9F1C' }),
  burnt: new THREE.MeshBasicMaterial({ color: '#FF3B3B' }),
  chop: new THREE.MeshBasicMaterial({ color: '#7CE38B' }),
};
const BAR_WIDTH = 1;
/** Bar thickness: thick enough to read from the game camera on a phone and on a desktop window. */
const BAR_HEIGHT = 0.16;

/**
 * A progress bar floating above a station: dark track, colored fill, white tick marks.
 * @param props.frac - fill fraction 0..1
 * @param props.fill - fill material
 * @param props.ticks - x fractions (0..1) where a white tick is drawn
 */
function Bar({ frac, fill, ticks }: { frac: number; fill: THREE.Material; ticks: number[] }) {
  const f = Math.max(0.001, Math.min(1, frac));
  return (
    <group position={[0, 1.0, 0.38]} raycast={() => null}>
      <mesh geometry={unitBox} material={barBackMat} scale={[BAR_WIDTH + 0.06, BAR_HEIGHT + 0.04, 0.1]} raycast={() => null} />
      <mesh geometry={unitBox} material={fill} position={[-BAR_WIDTH / 2 + (BAR_WIDTH * f) / 2, 0.01, 0.01]} scale={[BAR_WIDTH * f, BAR_HEIGHT, 0.1]} raycast={() => null} />
      {ticks.map((t) => (
        <mesh key={t} geometry={unitBox} material={barTickMat} position={[-BAR_WIDTH / 2 + BAR_WIDTH * t, 0.04, 0.02]} scale={[0.05, BAR_HEIGHT + 0.1, 0.12]} raycast={() => null} />
      ))}
    </group>
  );
}

// A flat arrow pointing down at food that is ready (or about to burn): the shape says "take me",
// so the signal never depends on colour or sound alone. It is a plate tilted toward the game
// camera (a pyramid would look like a plain square from above), with a dark backing for contrast.
const ARROW_SHAPE = new THREE.Shape([
  new THREE.Vector2(-0.14, 0.7),
  new THREE.Vector2(0.14, 0.7),
  new THREE.Vector2(0.14, 0.36),
  new THREE.Vector2(0.38, 0.36),
  new THREE.Vector2(0, 0),
  new THREE.Vector2(-0.38, 0.36),
  new THREE.Vector2(-0.14, 0.36),
]);
const arrowGeo = new THREE.ExtrudeGeometry(ARROW_SHAPE, { depth: 0.06, bevelEnabled: false });
const ARROW_MATS = {
  done: new THREE.MeshBasicMaterial({ color: '#FFD23F' }),
  late: new THREE.MeshBasicMaterial({ color: '#FF7A1A' }),
  back: new THREE.MeshBasicMaterial({ color: '#1D2B4F' }),
};
const ARROW_BASE_Y = 1.45;
/** Game camera elevation, so the arrow plate faces the lens (see Scene's CameraRig). */
const ARROW_TILT = -(66 * Math.PI) / 180;

/**
 * Bobbing "ready" arrow. Bobs slowly while the food is in its good window and fast once it is
 * late, so urgency also shows in the motion. Holds still (but stays visible) under reduced motion.
 * @param props.late - the good window has passed and the food is about to burn
 */
function ReadyMarker({ late }: { late: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const reduced = usePrefersReducedMotion();
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g || reduced) return;
    const speed = late ? 14 : 6;
    g.position.y = ARROW_BASE_Y + Math.abs(Math.sin(clock.elapsedTime * speed)) * 0.18;
    g.scale.setScalar(1 + Math.sin(clock.elapsedTime * speed * 2) * 0.06);
  });
  return (
    <group ref={ref} position={[0, ARROW_BASE_Y, 0.38]} rotation={[ARROW_TILT, 0, 0]} raycast={() => null}>
      <mesh geometry={arrowGeo} material={ARROW_MATS.back} scale={1.32} position={[0, -0.12, -0.05]} raycast={() => null} />
      <mesh geometry={arrowGeo} material={late ? ARROW_MATS.late : ARROW_MATS.done} raycast={() => null} />
    </group>
  );
}

/**
 * Cooking progress above a grill: a bar with a notch at "done" and a gold window right after it,
 * and a bobbing arrow once the food is ready. Shape (notch, window, arrow) and color both carry the state.
 * @param props.itemId - ingredient on the heat
 * @param props.ticks - ticks it has been cooking
 */
export function CookBar({ itemId, ticks }: { itemId: string; ticks: number }) {
  const cook = cookOf(getIngredient(itemId));
  if (!cook) return null;
  const total = cook.burnSec * TICKS_PER_SEC;
  const done = cook.cookSec * TICKS_PER_SEC;
  const perfect = cook.perfectSec * TICKS_PER_SEC;
  const fill = ticks >= total ? BAR_COLORS.burnt : ticks >= done + perfect ? BAR_COLORS.late : ticks >= done ? BAR_COLORS.done : BAR_COLORS.cooking;
  const ready = ticks >= done && ticks < total;
  return (
    <>
      <Bar frac={ticks / total} fill={fill} ticks={[done / total, (done + perfect) / total]} />
      {ready && <ReadyMarker late={ticks >= done + perfect} />}
    </>
  );
}

/**
 * Chopping progress above a board: a bar that fills while a chef cuts, with a white tick at the
 * end marking "done", so progress reads by length as well as color.
 * @param props.itemId - ingredient on the board
 * @param props.ticks - ticks chopped so far
 */
export function ChopBar({ itemId, ticks }: { itemId: string; ticks: number }) {
  const chop = stepsOf(getIngredient(itemId)).find((s) => s.kind === 'chop');
  if (chop?.kind !== 'chop') return null;
  return <Bar frac={ticks / (chop.chopSec * TICKS_PER_SEC)} fill={BAR_COLORS.chop} ticks={[1]} />;
}

/**
 * Work progress above a combine machine once it is fully loaded: the same bar a cut uses, since
 * both are "a chef or a motor is busy until the end tick".
 * @param props.kind - machine station kind
 * @param props.inputs - ingredients loaded into it
 * @param props.ticks - ticks of work so far
 */
export function WorkBar({ kind, inputs, ticks }: { kind: MachineStationKind; inputs: readonly IngredientItem[]; ticks: number }) {
  const ids = inputs.map((i) => i.id);
  const recipe = MACHINES[kind].recipes.find((r) => matchesInputs(ids, r));
  if (!recipe) return null;
  return <Bar frac={ticks / (recipe.workSec * TICKS_PER_SEC)} fill={BAR_COLORS.chop} ticks={[1]} />;
}

/**
 * Wash progress above a sink while a chef stands at it: the same bar a cut uses.
 * @param props.ticks - ticks of washing so far on the current plate
 */
export function WashBar({ ticks }: { ticks: number }) {
  return <Bar frac={ticks / (SINK.washSec * TICKS_PER_SEC)} fill={BAR_COLORS.chop} ticks={[1]} />;
}
