import { REGULARS_TUNING, getRegularPersona } from '../content/regulars.js';
import type { LevelDef } from '../content/types.js';
import { nextFloat, nextInt } from './rng.js';
import type { CustomerRef, GameEvent, GameState, Ticket } from './types.js';

/**
 * Regulars and VIPs. Everything here is inert unless the level carries a `regulars` block:
 * no RNG is drawn and no state is touched, so levels without it replay exactly as before.
 */

/** What the spawner should change about the order it is about to create. */
export interface CustomerPick {
  customer: CustomerRef;
  /** Set for regulars: their favourite dish replaces the random one. */
  recipeId?: string;
  /** Multiplier on the level's patience (VIPs have a shorter fuse). */
  patienceMult: number;
}

/**
 * Decide whether the order being spawned belongs to a VIP or a regular. Draws from the seeded
 * RNG, and only when the level enables regulars.
 * @param s - working copy of the state (its RNG advances)
 * @param level - level definition
 * @returns the pick, or null for an ordinary customer
 */
export function pickCustomer(s: GameState, level: LevelDef): CustomerPick | null {
  const cfg = level.regulars;
  if (!cfg || !s.customers) return null;

  const vip = cfg.vip;
  if (vip) {
    // Max one VIP open at once, and an optional cap per level. The roll only happens when a VIP
    // could actually arrive, so the stream does not depend on blocked rolls.
    const open = s.tickets.some((t) => t.customer?.kind === 'vip');
    const capped = vip.maxPerLevel !== undefined && s.customers.vipsArrived >= vip.maxPerLevel;
    if (!open && !capped && vip.personas.length > 0 && nextFloat(s) < vip.chance) {
      s.customers.vipsArrived += 1;
      const personaId = vip.personas[nextInt(s, vip.personas.length)] ?? '';
      return { customer: { personaId, kind: 'vip' }, patienceMult: vip.patienceMult };
    }
  }

  // A regular who is already waiting does not queue up twice. A favourite the level cannot make
  // is skipped (validateRegularsConfig reports it).
  const waiting = new Set(s.tickets.map((t) => t.customer?.personaId));
  const eligible = cfg.regulars.filter((id) => {
    const persona = getRegularPersona(id);
    return !waiting.has(id) && level.recipes.includes(persona.favouriteRecipeId);
  });
  if (eligible.length > 0 && nextFloat(s) < cfg.regularChance) {
    const personaId = eligible[nextInt(s, eligible.length)] ?? '';
    return {
      customer: { personaId, kind: 'regular' },
      recipeId: getRegularPersona(personaId).favouriteRecipeId,
      patienceMult: 1,
    };
  }
  return null;
}

/**
 * Loyalty tier of a regular: how many tiers their earlier serves have reached.
 * @param timesServed - times served well earlier in the run
 * @returns 0 for none, otherwise 1 + the index of the highest tier reached
 */
export function loyaltyTier(timesServed: number): number {
  let tier = 0;
  REGULARS_TUNING.loyaltyTiers.forEach((t, i) => {
    if (timesServed >= t.minServed) tier = i + 1;
  });
  return tier;
}

/**
 * Bonus tip for serving a regular or VIP. It is a share of the normal tip, so it shrinks as the
 * customer's patience runs down and never rewards a slow serve.
 * @param s - state (read only)
 * @param ticket - the ticket being served
 * @param tip - the normal tip already computed for it
 * @returns the extra points, 0 for ordinary customers
 */
export function customerBonusTip(s: GameState, ticket: Ticket, tip: number): number {
  const c = ticket.customer;
  if (!c) return 0;
  if (c.kind === 'vip') return Math.round(tip * (REGULARS_TUNING.vipTipMult - 1));
  const tier = loyaltyTier(s.customers?.loyalty[c.personaId] ?? 0);
  const extra = tier > 0 ? (REGULARS_TUNING.loyaltyTiers[tier - 1]?.extraTipMult ?? 0) : 0;
  return Math.round(tip * (REGULARS_TUNING.regularTipMult + extra - 1));
}

/**
 * Record a served regular or VIP: loyalty, stats and events.
 * @param s - working copy of the state
 * @param ticket - the ticket that was just served
 * @param bonusTip - the bonus already paid
 * @param events - event sink
 */
export function recordCustomerServed(s: GameState, ticket: Ticket, bonusTip: number, events: GameEvent[]): void {
  const c = ticket.customer;
  if (!c || !s.customers) return;
  if (c.kind === 'vip') {
    s.stats.vipsServed = (s.stats.vipsServed ?? 0) + 1;
    events.push({ type: 'vipServed', ticketId: ticket.id, personaId: c.personaId, bonusTip });
    return;
  }
  const before = s.customers.loyalty[c.personaId] ?? 0;
  s.customers.loyalty[c.personaId] = before + 1;
  s.stats.regularsServed = (s.stats.regularsServed ?? 0) + 1;
  events.push({
    type: 'regularServed',
    ticketId: ticket.id,
    personaId: c.personaId,
    bonusTip,
    loyaltyTier: loyaltyTier(before),
    timesServed: before + 1,
  });
}

/**
 * Report a customer who gave up. Only VIPs get a dedicated event; the streak reset itself is the
 * existing walk-out rule in the ticket loop.
 * @param ticket - the ticket that expired
 * @param events - event sink
 */
export function recordCustomerLeft(ticket: Ticket, events: GameEvent[]): void {
  if (ticket.customer?.kind === 'vip') {
    events.push({ type: 'vipLeft', ticketId: ticket.id, personaId: ticket.customer.personaId });
  }
}
