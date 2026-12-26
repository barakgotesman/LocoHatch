import { getIngredient, TICKS_PER_SEC } from '@loco/shared';
import type { IngredientItem, Thing } from '@loco/shared';
import { FOOD } from './theme';

/**
 * One ingredient. Every state change also changes the shape (whole vs chopped, thick vs flat
 * burnt), so state never depends on color alone.
 * @param props.item - the ingredient
 * @param props.y - height of its base
 */
export function IngredientMesh({ item, y }: { item: IngredientItem; y: number }) {
  switch (item.id) {
    case 'bun':
      return (
        <mesh position={[0, y + 0.08, 0]} castShadow>
          <cylinderGeometry args={[0.27, 0.3, 0.16, 16]} />
          <meshStandardMaterial color={FOOD.bun} roughness={0.7} />
        </mesh>
      );
    case 'fries': {
      // A bundle of sticks: pale and upright raw, golden when cooked, short and dark when burnt.
      const color = item.cook === 'raw' ? FOOD.friesRaw : item.cook === 'cooked' ? FOOD.friesCooked : FOOD.friesBurnt;
      const h = item.cook === 'burnt' ? 0.12 : 0.24;
      return (
        <group position={[0, y, 0]}>
          {[-0.09, 0, 0.09].map((x, i) => (
            <mesh key={i} position={[x, h / 2, (i - 1) * 0.04]} rotation={[0, 0, (i - 1) * 0.18]} castShadow>
              <boxGeometry args={[0.06, h, 0.06]} />
              <meshStandardMaterial color={color} roughness={0.7} emissive={item.perfect ? '#FFC857' : '#000000'} emissiveIntensity={0.35} />
            </mesh>
          ))}
        </group>
      );
    }
    case 'cheese':
      // A square slice: the only square food, so it reads apart from the round toppings.
      return (
        <mesh position={[0, y + 0.025, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <boxGeometry args={[0.44, 0.05, 0.44]} />
          <meshStandardMaterial color={FOOD.cheese} roughness={0.5} />
        </mesh>
      );
    case 'lettuce':
    case 'tomato': {
      const color = item.id === 'lettuce' ? FOOD.lettuce : FOOD.tomato;
      if (!item.chopped) {
        // Whole: a round head or fruit.
        return (
          <mesh position={[0, y + 0.2, 0]} castShadow>
            <sphereGeometry args={[0.2, 14, 12]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
        );
      }
      // Chopped: a thin layer, flat like a burger topping.
      return (
        <mesh position={[0, y + 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.29, 0.29, 0.06, item.id === 'lettuce' ? 7 : 16]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
      );
    }
    default: {
      const color = item.cook === 'raw' ? FOOD.pattyRaw : item.cook === 'cooked' ? FOOD.pattyCooked : FOOD.pattyBurnt;
      const h = item.cook === 'burnt' ? 0.05 : 0.09;
      return (
        <mesh position={[0, y + h / 2, 0]} castShadow>
          <cylinderGeometry args={[0.25, 0.25, h, 16]} />
          <meshStandardMaterial color={color} roughness={0.8} emissive={item.perfect ? '#FFC857' : '#000000'} emissiveIntensity={0.35} />
        </mesh>
      );
    }
  }
}

/**
 * Height one ingredient adds to a stack.
 * @param item - the ingredient
 * @returns height in tile units
 */
export function itemHeight(item: IngredientItem): number {
  switch (item.id) {
    case 'bun':
      return 0.16;
    case 'cheese':
      return 0.05;
    case 'fries':
      return item.cook === 'burnt' ? 0.12 : 0.24;
    case 'lettuce':
    case 'tomato':
      return item.chopped ? 0.06 : 0.4;
    default:
      return item.cook === 'burnt' ? 0.05 : 0.09;
  }
}

/**
 * A loose ingredient or a plate with its contents, drawn at the origin of its parent group.
 * @param props.thing - what to draw
 * @param props.y - base height
 */
export function ThingMesh({ thing, y = 0 }: { thing: Thing; y?: number }) {
  if (thing.kind === 'ingredient') return <IngredientMesh item={thing.item} y={y} />;
  let top = y + 0.04;
  return (
    <group>
      <mesh position={[0, y + 0.02, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.3, 0.04, 20]} />
        <meshStandardMaterial color={FOOD.plate} roughness={0.4} />
      </mesh>
      {thing.items.map((item, i) => {
        const at = top;
        top += itemHeight(item);
        return <IngredientMesh key={i} item={item} y={at} />;
      })}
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
  const width = 0.84;
  const frac = Math.min(1, ticks / total);
  const color = ticks >= total ? '#FF3B3B' : ticks >= done + perfect ? '#FF9F1C' : ticks >= done ? '#FFD23F' : '#4DD0E1';
  return (
    <group position={[0, 0.95, 0.38]}>
      <mesh>
        <boxGeometry args={[width, 0.07, 0.1]} />
        <meshBasicMaterial color="#10101c" />
      </mesh>
      <mesh position={[-width / 2 + (width * frac) / 2, 0.02, 0]}>
        <boxGeometry args={[Math.max(0.001, width * frac), 0.07, 0.1]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[-width / 2 + (width * done) / total, 0.05, 0]}>
        <boxGeometry args={[0.04, 0.12, 0.12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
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
  const width = 0.84;
  const frac = Math.min(1, ticks / (chop.chopSec * TICKS_PER_SEC));
  return (
    <group position={[0, 0.95, 0.38]}>
      <mesh>
        <boxGeometry args={[width, 0.07, 0.1]} />
        <meshBasicMaterial color="#10101c" />
      </mesh>
      <mesh position={[-width / 2 + (width * frac) / 2, 0.02, 0]}>
        <boxGeometry args={[Math.max(0.001, width * frac), 0.07, 0.1]} />
        <meshBasicMaterial color="#7CE38B" />
      </mesh>
      <mesh position={[width / 2, 0.05, 0]}>
        <boxGeometry args={[0.04, 0.12, 0.12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}
