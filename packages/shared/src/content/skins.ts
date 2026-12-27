/**
 * Chef skins: purely cosmetic. Nothing in the engine, the levels or the server rules may read a
 * skin; it only travels with a player so every screen can draw their chef. The 3D model of each
 * skin lives in the web app (rendering/models/skins.ts) and looks the id up here.
 */

/** Every skin a player can wear, in carousel order. */
export const CHEF_SKIN_IDS = ['classic', 'mexican', 'pirate', 'sushi', 'pizzaiolo', 'viking', 'astronaut', 'robot', 'cowboy', 'shihtzu'] as const;
export type ChefSkinId = (typeof CHEF_SKIN_IDS)[number];

/**
 * The swatches a player may paint their hat (the skin's accent part) with. Ids travel on the
 * wire; hex values are only for drawing. Tunable here without touching rendering.
 */
export const HAT_COLORS = [
  { id: 'white', hex: '#FFFFFF' },
  { id: 'red', hex: '#E4553F' },
  { id: 'orange', hex: '#F28C28' },
  { id: 'yellow', hex: '#F2C230' },
  { id: 'green', hex: '#4E9A58' },
  { id: 'blue', hex: '#3B8ED0' },
  { id: 'purple', hex: '#7B4FD6' },
  { id: 'black', hex: '#2B2B3A' },
] as const;
export const HAT_COLOR_IDS = ['white', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'black'] as const;
export type HatColorId = (typeof HAT_COLORS)[number]['id'];

/** One entry of the skin table. */
export interface ChefSkinDef {
  id: ChefSkinId;
  /** Key for the (rarely shown) display name; resolved by the UI. */
  nameKey: string;
  /** Short English fallback, shown as small text under the carousel. */
  name: string;
  /** Hat colour a new player starts with for this skin. */
  defaultHat: HatColorId;
}

export const CHEF_SKINS: Record<ChefSkinId, ChefSkinDef> = {
  classic: { id: 'classic', nameKey: 'skin.classic', name: 'Chef', defaultHat: 'white' },
  mexican: { id: 'mexican', nameKey: 'skin.mexican', name: 'Sombrero', defaultHat: 'red' },
  pirate: { id: 'pirate', nameKey: 'skin.pirate', name: 'Pirate', defaultHat: 'black' },
  sushi: { id: 'sushi', nameKey: 'skin.sushi', name: 'Sushi', defaultHat: 'red' },
  pizzaiolo: { id: 'pizzaiolo', nameKey: 'skin.pizzaiolo', name: 'Pizza', defaultHat: 'green' },
  viking: { id: 'viking', nameKey: 'skin.viking', name: 'Viking', defaultHat: 'blue' },
  astronaut: { id: 'astronaut', nameKey: 'skin.astronaut', name: 'Astro', defaultHat: 'orange' },
  robot: { id: 'robot', nameKey: 'skin.robot', name: 'Robot', defaultHat: 'yellow' },
  cowboy: { id: 'cowboy', nameKey: 'skin.cowboy', name: 'Cowboy', defaultHat: 'orange' },
  shihtzu: { id: 'shihtzu', nameKey: 'skin.shihtzu', name: 'Shih Tzu', defaultHat: 'red' },
};

export const DEFAULT_SKIN: ChefSkinId = 'classic';

/** A player's chosen look. */
export interface ChefLook {
  skin: ChefSkinId;
  hat: HatColorId;
}

/** Look of a player who never chose one (solo default, older clients). */
export const DEFAULT_LOOK: ChefLook = { skin: DEFAULT_SKIN, hat: CHEF_SKINS[DEFAULT_SKIN].defaultHat };

/**
 * @param id - hat colour id
 * @returns its CSS hex
 */
export function hatHex(id: HatColorId): string {
  return HAT_COLORS.find((c) => c.id === id)?.hex ?? '#FFFFFF';
}
