import type { IntroElement, StationKind } from '@loco/shared';

/**
 * Greybox item icons. Mirrors the HUD's ticket icons (features/play/Hud.tsx) and adds the intro
 * tokens. Promote to a shared module once the art milestone replaces both with real art.
 */
export const ITEM_ICON: Record<string, string> = {
  bun: '🍞',
  patty: '🥩',
  lettuce: '🥬',
  tomato: '🍅',
  cheese: '🧀',
  fries: '🍟',
  plate: '🍽️',
  dish: '🍔',
  burnt: '🌑',
};

/** Greybox station icons, each paired with a tile tint so color is never the only cue. */
export const STATION_ICON: Record<StationKind, { icon: string; tint: string }> = {
  crate: { icon: '📦', tint: 'bg-amber-800/80' },
  counter: { icon: '⬜', tint: 'bg-slate-500/80' },
  grill: { icon: '♨️', tint: 'bg-zinc-700' },
  fryer: { icon: '🫧', tint: 'bg-yellow-700/80' },
  board: { icon: '🔪', tint: 'bg-orange-200/80' },
  plateRack: { icon: '🍽️', tint: 'bg-sky-200/80' },
  hatch: { icon: '🛎️', tint: 'bg-emerald-700/80' },
  trash: { icon: '🗑️', tint: 'bg-stone-600' },
};

/**
 * Icon for a new element in a card header.
 * @param e - recipe, ingredient or station
 * @returns an emoji
 */
export function elementIcon(e: IntroElement): string {
  if (e.kind === 'station') return STATION_ICON[e.id as StationKind]?.icon ?? '❔';
  return ITEM_ICON[e.id] ?? '❔';
}
