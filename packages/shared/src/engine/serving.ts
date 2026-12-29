import { getLevel } from '../content/levels.js';
import { getRecipe } from '../content/recipes.js';
import { SCORING } from '../content/scoring.js';
import { comboFinishBonus } from '../content/combos.js';
import { TICKS_PER_SEC } from './constants.js';
import { customerBonusTip, recordCustomerServed } from './regulars.js';
import { recyclePlate } from './stations/rack.js';
import { comboPartIndex, ticketAccepts, ticketValue } from './tickets.js';
import type { ChefState, GameEvent, GameState, IngredientItem, Ticket } from './types.js';

/**
 * Hand the plate in a chef's hands to the oldest ticket it satisfies, and score it.
 * @param s - working copy of the state
 * @param chef - the serving chef (must hold a plate)
 * @param events - event sink
 */
export function serve(s: GameState, chef: ChefState, events: GameEvent[]): void {
  const plate = chef.held;
  if (!plate || plate.kind !== 'plate') return;
  const level = getLevel(s.levelId);
  const index = s.tickets.findIndex((t) => ticketAccepts(t, plate.items));
  const ticket = s.tickets[index];
  if (!ticket) {
    events.push({ type: 'rejected', chef: chef.id });
    return;
  }

  // The streak rewards serving the oldest open ticket; anything else pays base rate and resets it.
  const inOrder = index === 0;
  const multiplier = inOrder ? Math.min(SCORING.multiplierCap, 1 + s.streak) : 1;
  const rush = s.tick >= (level.durationSec - level.rushSec) * TICKS_PER_SEC;
  const tip = Math.round(SCORING.tipMax * (ticket.remainingTicks / ticket.patienceTicks) * (rush ? 2 : 1));
  const perfect = plate.items.filter((i) => i.perfect).length;
  // Regulars and VIPs: extra tip from content tunables; 0 (and no state touched) for everyone else.
  const bonusTip = customerBonusTip(s, ticket, tip);
  // Combo ticket: each part is served on its own; the ticket closes with the last one.
  if (ticket.combo) {
    serveComboPart(s, chef, plate.items, ticket, { inOrder, multiplier, tip, perfect }, events);
    return;
  }
  const points = (ticketValue(ticket) + tip + bonusTip + perfect * SCORING.perfectBonus) * multiplier;

  s.score += points;
  s.streak = inOrder ? s.streak + 1 : 0;
  s.stats.bestStreak = Math.max(s.stats.bestStreak, s.streak);
  s.stats.served += 1;
  s.tickets.splice(index, 1);
  chef.held = null;
  recyclePlate(s, true);
  events.push({
    type: 'served',
    chef: chef.id,
    ticketId: ticket.id,
    points,
    tip: tip + bonusTip,
    perfect,
    multiplier,
    inOrder,
    ...(ticket.modifier ? { modifier: ticket.modifier } : {}),
  });
  recordCustomerServed(s, ticket, bonusTip, events);
}

/**
 * Serve one plate against a combo ticket. Every part pays its own recipe value and perfect bonus
 * at the current streak multiplier; the tip and the finish bonus are paid with the LAST part.
 * Streak: an out-of-order serve (any part) resets it, as for any ticket; it only grows when the
 * combo is finished in order. If the customer walks out half way, points already paid stay, the
 * ticket counts as one expired customer and the streak resets (the usual walk-out rule).
 * @param s - working copy of the state
 * @param chef - the serving chef, holding the plate
 * @param items - what is on the plate
 * @param ticket - the combo ticket (an element of `s.tickets`)
 * @param ctx - values already worked out by `serve`
 * @param events - event sink
 */
export function serveComboPart(
  s: GameState,
  chef: ChefState,
  items: readonly IngredientItem[],
  ticket: Ticket,
  ctx: { inOrder: boolean; multiplier: number; tip: number; perfect: number },
  events: GameEvent[],
): void {
  const combo = ticket.combo!;
  const part = comboPartIndex(ticket, items);
  combo.done[part] = true;
  const remaining = combo.done.filter((d) => !d).length;
  const finished = remaining === 0;
  const own = getRecipe(combo.recipes[part]!).value + ctx.perfect * SCORING.perfectBonus;
  const points = (finished ? own + ctx.tip + comboFinishBonus(combo.recipes.length) : own) * ctx.multiplier;
  s.score += points;
  if (!ctx.inOrder) s.streak = 0;
  else if (finished) s.streak += 1;
  s.stats.bestStreak = Math.max(s.stats.bestStreak, s.streak);
  chef.held = null;
  recyclePlate(s, true);
  if (!finished) {
    events.push({ type: 'comboPart', chef: chef.id, ticketId: ticket.id, part, recipeId: combo.recipes[part]!, points, remaining });
    return;
  }
  s.stats.served += 1;
  s.tickets.splice(s.tickets.indexOf(ticket), 1);
  events.push({
    type: 'served',
    chef: chef.id,
    ticketId: ticket.id,
    points,
    tip: ctx.tip,
    perfect: ctx.perfect,
    multiplier: ctx.multiplier,
    inOrder: ctx.inOrder,
    parts: combo.recipes.length,
  });
}

/**
 * Update the award tallies from this tick's events. Runs after all rules, reads events only, and
 * never changes anything the rules look at. Events arrive in the order they happened, so a chef
 * leaving a plate on a counter and a teammate lifting it in the same tick still counts as a pass.
 * @param s - working copy of the state
 * @param events - this tick's events
 */
export function tally(s: GameState, events: readonly GameEvent[]): void {
  for (const e of events) {
    switch (e.type) {
      case 'plated': {
        const mine = s.chefStats[e.chef];
        if (mine) mine.plated += 1;
        // An ingredient added from a counter leaves nothing behind to pass on.
        delete s.placedBy[e.stationId];
        break;
      }
      case 'placed':
        s.placedBy[e.stationId] = e.chef;
        break;
      case 'took': {
        const from = s.placedBy[e.stationId];
        if (from !== undefined) {
          const giver = s.chefStats[from];
          if (from !== e.chef && giver) giver.passed += 1;
          delete s.placedBy[e.stationId];
        }
        break;
      }
      case 'trashed': {
        const mine = s.chefStats[e.chef];
        if (mine && e.burnt) mine.burntTrashed += 1;
        break;
      }
      case 'extinguished': {
        const mine = s.chefStats[e.chef];
        if (mine) mine.fires = (mine.fires ?? 0) + 1;
        break;
      }
      case 'served': {
        const mine = s.chefStats[e.chef];
        if (mine) {
          mine.served += 1;
          mine.perfect += e.perfect;
        }
        break;
      }
    }
  }
}
