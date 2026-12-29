/**
 * Words for the How to play screen, as data. Every line is a few words: the diagrams and 3D
 * models do the teaching. The rules described here are the ones in docs/spec.md section 2.
 */
import type { StationKind } from '@loco/shared';
import type { IconName } from '../components/Icon';

/** The sections of the guide, in reading order. `id` is also the anchor and the nav chip. */
export type GuideId = 'move' | 'cook' | 'serve' | 'tickets' | 'streak' | 'stars' | 'burn' | 'stations' | 'together';

export interface GuideSection {
  id: GuideId;
  icon: IconName;
  title: string;
  /** Short captions beside the pictures. */
  lines: readonly string[];
}

export const GUIDE_SECTIONS: readonly GuideSection[] = [
  { id: 'move', icon: 'hand', title: 'Walk', lines: ['Tap to walk and act.', 'Queue up to 3 taps.', 'Double-tap to dash.', 'Hold your chef to clear.'] },
  { id: 'cook', icon: 'flame', title: 'Cook', lines: ['Grab from a crate.', 'Grill and fry on their own.', 'Chop at the board: stay there.'] },
  { id: 'serve', icon: 'bell', title: 'Serve', lines: ['One thing in hand.', 'Build the dish on a plate.', 'Plates take only what a dish needs.', 'Carry it to the one hatch.'] },
  { id: 'tickets', icon: 'receipt', title: 'Tickets', lines: ['Each ticket is one dish.', 'The bar is their patience.', 'Fast service, bigger tip.'] },
  { id: 'streak', icon: 'crown', title: 'Streak', lines: ['Serve the oldest ticket first.', 'Each one raises the bonus.', 'Another ticket, or a walk-out, resets it.'] },
  { id: 'stars', icon: 'star', title: 'Stars', lines: ['Score fills the stars.', 'One star is always in reach.', 'Replay to get all three.'] },
  { id: 'burn', icon: 'alert', title: 'Burnt', lines: ['Too long on the heat burns it.', 'Burnt food goes in the trash.', 'The streak stays safe.'] },
  { id: 'stations', icon: 'chefHat', title: 'Kitchen', lines: [] },
  { id: 'together', icon: 'together', title: 'Together', lines: ['Share a room code.', 'Same kitchen, same orders.', 'Split the work.', 'The host can pause for all.'] },
];

/** One station in the kitchen showcase. */
export interface StationNote {
  station: StationKind;
  name: string;
  /** What it does, in three to five words. */
  does: string;
}

export const STATION_NOTES: readonly StationNote[] = [
  { station: 'crate', name: 'Crate', does: 'Endless fresh ingredients' },
  { station: 'counter', name: 'Counter', does: 'Set food down, stage plates' },
  { station: 'grill', name: 'Grill', does: 'Cooks patties, then burns them' },
  { station: 'board', name: 'Board', does: 'Chop veg while you stay' },
  { station: 'fryer', name: 'Fryer', does: 'Crisp fries, watch the clock' },
  { station: 'plateRack', name: 'Plates', does: 'Only what a dish needs fits' },
  { station: 'hatch', name: 'Hatch', does: 'The only serving window' },
  { station: 'trash', name: 'Trash', does: 'Bin burnt or wrong food' },
];

/** Ingredients shown beside the stations (ids from content/ingredients). */
export const SHOWCASE_INGREDIENTS: readonly string[] = ['bun', 'patty', 'lettuce', 'tomato', 'cheese', 'fries'];
