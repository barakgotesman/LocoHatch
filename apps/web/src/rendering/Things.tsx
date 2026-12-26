import * as THREE from 'three';
import { getIngredient, TICKS_PER_SEC } from '@loco/shared';
import type { Thing } from '@loco/shared';
import { THING } from './ids';
import { FoodMesh, PlateMesh, foodHeight } from './models/food';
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
const BAR_WIDTH = 0.84;

/**
 * A progress bar floating above a station: dark track, colored fill, white tick marks.
 * @param props.frac - fill fraction 0..1
 * @param props.fill - fill material
 * @param props.ticks - x fractions (0..1) where a white tick is drawn
 */
function Bar({ frac, fill, ticks }: { frac: number; fill: THREE.Material; ticks: number[] }) {
  const f = Math.max(0.001, Math.min(1, frac));
  return (
    <group position={[0, 0.95, 0.38]} raycast={() => null}>
      <mesh geometry={unitBox} material={barBackMat} scale={[BAR_WIDTH + 0.04, 0.09, 0.1]} raycast={() => null} />
      <mesh geometry={unitBox} material={fill} position={[-BAR_WIDTH / 2 + (BAR_WIDTH * f) / 2, 0.01, 0.01]} scale={[BAR_WIDTH * f, 0.07, 0.1]} raycast={() => null} />
      {ticks.map((t) => (
        <mesh key={t} geometry={unitBox} material={barTickMat} position={[-BAR_WIDTH / 2 + BAR_WIDTH * t, 0.04, 0.02]} scale={[0.04, 0.14, 0.12]} raycast={() => null} />
      ))}
    </group>
  );
}

/**
 * Cooking progress above a grill: a bar with a notch at "done" and a gold window right after it.
 * Shape (notch, window) and color both carry the state.
 * @param props.itemId - ingredient on the heat
 * @param props.ticks - ticks it has been cooking
 */
export function CookBar({ itemId, ticks }: { itemId: string; ticks: number }) {
  const cook = getIngredient(itemId).cook;
  if (!cook) return null;
  const total = cook.burnSec * TICKS_PER_SEC;
  const done = cook.cookSec * TICKS_PER_SEC;
  const perfect = cook.perfectSec * TICKS_PER_SEC;
  const fill = ticks >= total ? BAR_COLORS.burnt : ticks >= done + perfect ? BAR_COLORS.late : ticks >= done ? BAR_COLORS.done : BAR_COLORS.cooking;
  return <Bar frac={ticks / total} fill={fill} ticks={[done / total, (done + perfect) / total]} />;
}

/**
 * Chopping progress above a board: a bar that fills while a chef cuts, with a white tick at the
 * end marking "done", so progress reads by length as well as color.
 * @param props.itemId - ingredient on the board
 * @param props.ticks - ticks chopped so far
 */
export function ChopBar({ itemId, ticks }: { itemId: string; ticks: number }) {
  const chop = getIngredient(itemId).chop;
  if (!chop) return null;
  return <Bar frac={ticks / (chop.chopSec * TICKS_PER_SEC)} fill={BAR_COLORS.chop} ticks={[1]} />;
}
