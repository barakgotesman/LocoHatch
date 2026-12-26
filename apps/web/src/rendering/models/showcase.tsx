import * as THREE from 'three';
import type { CookState, StationKind } from '@loco/shared';
import { COOK, INGREDIENT, STATION } from '../ids';
import { MATERIALS, matteMat } from '../materials';
import type { MatKey } from '../materials';
import { ACTIVE_THEME, STATION_COLOR } from '../theme';
import { CrateContents, FoodMesh, PlateMesh } from './food';
import type { FoodItem } from './food';
import { signGeometry } from './signs';
import { stationModel, stationTop } from './stations';

/**
 * Standalone models for screens outside the kitchen (tutorial, cards): every station and item as
 * a plain component that needs no game state. Each sits with its base at its parent's origin, one
 * tile wide, front toward +z. Place them inside any react-three-fiber Canvas with some light
 * (ModelLights gives the kitchen's look).
 */

const HEAT_MATERIALS = {
  grill: { idle: new THREE.MeshBasicMaterial({ color: STATION_COLOR.heatIdle, toneMapped: false }), hot: new THREE.MeshBasicMaterial({ color: STATION_COLOR.heatHot, toneMapped: false }) },
  oil: { idle: new THREE.MeshBasicMaterial({ color: STATION_COLOR.oilIdle, toneMapped: false }), hot: new THREE.MeshBasicMaterial({ color: STATION_COLOR.oilHot, toneMapped: false }) },
};

/**
 * The daytime sun and sky used in the kitchen, without shadows.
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

/**
 * The body of any station.
 * @param props.kind - station kind
 * @param props.hot - glow the grill plate or fryer oil as if something is on it
 */
export function StationBodyModel({ kind, hot = false }: { kind: StationKind; hot?: boolean }) {
  const { parts, heat } = stationModel(kind, ACTIVE_THEME);
  return (
    <group>
      {(Object.keys(parts) as MatKey[]).map((slot) => (
        <mesh key={slot} geometry={parts[slot]!} material={MATERIALS[slot]} />
      ))}
      {heat && <mesh geometry={heat.geometry} material={HEAT_MATERIALS[heat.kind][hot ? 'hot' : 'idle']} />}
    </group>
  );
}

/** Plate rack with its stacked plates. */
export function PlateRackModel() {
  return <StationBodyModel kind={STATION.plateRack} />;
}

/**
 * Grill.
 * @param props.hot - plate glowing
 */
export function GrillModel({ hot }: { hot?: boolean }) {
  return <StationBodyModel kind={STATION.grill} hot={hot} />;
}

/** Cutting board on its cabinet. */
export function BoardModel() {
  return <StationBodyModel kind={STATION.board} />;
}

/**
 * Fryer.
 * @param props.hot - oil glowing
 */
export function FryerModel({ hot }: { hot?: boolean }) {
  return <StationBodyModel kind={STATION.fryer} hot={hot} />;
}

/** Serving hatch ledge. */
export function HatchModel() {
  return <StationBodyModel kind={STATION.hatch} />;
}

/** Trash bin. */
export function TrashModel() {
  return <StationBodyModel kind={STATION.trash} />;
}

/** Empty counter. */
export function CounterModel() {
  return <StationBodyModel kind={STATION.counter} />;
}

/**
 * Ingredient crate.
 * @param props.ingredient - what is heaped inside; omit for an empty crate
 */
export function CrateModel({ ingredient }: { ingredient?: string }) {
  return (
    <group>
      <StationBodyModel kind={STATION.crate} />
      {ingredient && (
        <group position={[0, stationTop(STATION.crate) + 0.03, 0]}>
          <CrateContents ingredient={ingredient} />
        </group>
      )}
    </group>
  );
}

/**
 * The badge the kitchen floats over a station, facing +y. Renders nothing for crate and counter.
 * @param props.kind - station kind
 */
export function StationSignModel({ kind }: { kind: StationKind }) {
  const geometry = signGeometry(kind);
  return geometry && <mesh geometry={geometry} material={matteMat} />;
}

/** What an ingredient looks like: its cook and chop state. */
export interface IngredientLook {
  cook?: CookState;
  chopped?: boolean;
  perfect?: boolean;
}

/**
 * Turn a look into the item shape the food models read.
 * @param id - ingredient id
 * @param look - cook, chop and perfect state
 * @returns the item
 */
function toItem(id: string, { cook = COOK.raw, chopped = false, perfect = false }: IngredientLook): FoodItem {
  return { id, cook, chopped, perfect };
}

/**
 * Any ingredient by id.
 * @param props.id - ingredient id
 */
export function IngredientModel({ id, ...look }: { id: string } & IngredientLook) {
  return <FoodMesh item={toItem(id, look)} y={0} />;
}

/** Whole bun. */
export function BunModel() {
  return <IngredientModel id={INGREDIENT.bun} />;
}

/**
 * Patty.
 * @param props.cook - raw, cooked or burnt
 */
export function PattyModel(look: IngredientLook) {
  return <IngredientModel id={INGREDIENT.patty} {...look} />;
}

/**
 * Lettuce.
 * @param props.chopped - ruffled layer instead of a head
 */
export function LettuceModel(look: IngredientLook) {
  return <IngredientModel id={INGREDIENT.lettuce} {...look} />;
}

/**
 * Tomato.
 * @param props.chopped - slices instead of a whole fruit
 */
export function TomatoModel(look: IngredientLook) {
  return <IngredientModel id={INGREDIENT.tomato} {...look} />;
}

/** Cheese slice. */
export function CheeseModel() {
  return <IngredientModel id={INGREDIENT.cheese} />;
}

/**
 * Fries.
 * @param props.cook - raw sticks, golden carton or burnt heap
 */
export function FriesModel(look: IngredientLook) {
  return <IngredientModel id={INGREDIENT.fries} {...look} />;
}

/**
 * A plated dish, stacked the way the kitchen draws it.
 * @param props.items - ingredients in plating order; cook defaults to raw, so pass "cooked" for patties and fries
 */
export function DishModel({ items }: { items: readonly ({ id: string } & IngredientLook)[] }) {
  return <PlateMesh items={items.map((i) => toItem(i.id, i))} />;
}

/** Empty plate. */
export function PlateModel() {
  return <PlateMesh items={[]} />;
}
