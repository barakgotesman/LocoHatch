import { z } from 'zod';
import type { Command } from '../engine/types.js';
import { CHEF_SKIN_IDS, HAT_COLOR_IDS } from '../content/skins.js';
import type { ChefSkinId, HatColorId } from '../content/skins.js';

/**
 * Wire protocol between phones and the co-op server. Every message is validated with these
 * schemas on arrival, on both sides. Clients send intents only: never positions, scores or
 * which chef they control (the server knows each socket's seat).
 */

/** Room codes: 4 letters, without the easily confused I and O. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS = 4;

/** Chef colors a player can pick. Shapes (hats) pair with color in the art pass. */
export const CHEF_COLORS = ['red', 'blue', 'green', 'yellow'] as const;
export type ChefColor = (typeof CHEF_COLORS)[number];

export const RoomCodeSchema = z
  .string()
  .length(ROOM_CODE_LENGTH)
  .transform((s) => s.toUpperCase())
  .refine((s) => [...s].every((c) => ROOM_CODE_ALPHABET.includes(c)), 'bad room code');

const ColorSchema = z.enum(CHEF_COLORS);

/** Cosmetic skin and hat colour. Optional on the wire so older clients keep working; the server fills defaults. */
const SkinSchema = z.enum(CHEF_SKIN_IDS);
const HatSchema = z.enum(HAT_COLOR_IDS);

/** A tile coordinate from a tap. Bounded so a hostile client cannot send huge numbers. */
const TileSchema = z.object({ x: z.number().finite().min(-1).max(64), y: z.number().finite().min(-1).max(64) });

/**
 * Who is at the hatch for an order from a regular or a VIP (engine `Ticket.customer`). Optional on
 * the ticket, so snapshots and event payloads from levels without regulars stay valid unchanged.
 */
export const CustomerRefSchema = z.object({
  personaId: z.string().min(1).max(40),
  kind: z.enum(['regular', 'vip']),
});
export type CustomerRefMessage = z.infer<typeof CustomerRefSchema>;

/** The ticket shape as seen on the wire; `customer` is optional so old tickets still validate. */
export const TicketViewSchema = z.object({
  id: z.number().int(),
  recipeId: z.string().min(1).max(40),
  patienceTicks: z.number().int(),
  remainingTicks: z.number().int(),
  customer: CustomerRefSchema.optional(),
  /** Combo tickets only: the parts and which are served. Optional so older tickets still validate. */
  combo: z
    .object({
      recipes: z.array(z.string().min(1).max(40)).min(2).max(3),
      done: z.array(z.boolean()).min(2).max(3),
    })
    .optional(),
});

/** Opaque id the client keeps to reclaim its seat after a dropped connection. */
const PlayerTokenSchema = z.string().min(8).max(64);

/** One player intent. Mirrors engine Command minus the chef index, which the server fills in. */
export const IntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('tapStation'), stationId: z.string().min(1).max(40) }),
  z.object({ type: z.literal('tapFloor'), to: TileSchema }),
  z.object({ type: z.literal('clearQueue') }),
  z.object({ type: z.literal('dash'), to: TileSchema }),
]);
export type Intent = z.infer<typeof IntentSchema>;

/**
 * Largest road position a message may carry, in pad units (0 = first pad). A loose bound for
 * hostile input; the server checks it against the real number of levels.
 */
export const MAX_ROAD_AT = 63;

/** Where a position on the map road is: 0 is the first level's pad, 1 the second, fractions lie between. */
const RoadAtSchema = z.number().finite().min(0).max(MAX_ROAD_AT);

export const EMOTES = ['needBun', 'mine', 'thanks', 'hurry'] as const;
export type Emote = (typeof EMOTES)[number];

/**
 * End-of-level awards as carried by the `levelEnd` event inside `game:events`. Optional so an
 * older server's event (no awards) stays valid. Clients only ever receive this; they never send
 * stats. The web client parses it with this schema before showing anything.
 */
export const AwardResultSchema = z.object({ id: z.string().min(1).max(32), seat: z.number().int().min(0).max(MAX_PLAYERS - 1) });
export const LevelEndEventSchema = z.object({
  type: z.literal('levelEnd'),
  score: z.number(),
  stars: z.number().int().min(0).max(3),
  awards: z.array(AwardResultSchema).max(16).optional(),
});

/** Content version a phone was built with (CONTENT_VERSION). Optional so older clients keep working. */
const ContentVersionSchema = z.number().int().min(0).max(1_000_000);

/** Messages a client may send, keyed by socket event name. */
export const ClientMessages = {
  'room:create': z.object({ color: ColorSchema, token: PlayerTokenSchema, skin: SkinSchema.optional(), hat: HatSchema.optional(), contentVersion: ContentVersionSchema.optional() }),
  'room:join': z.object({ code: RoomCodeSchema, color: ColorSchema, token: PlayerTokenSchema, skin: SkinSchema.optional(), hat: HatSchema.optional(), contentVersion: ContentVersionSchema.optional() }),
  'room:ready': z.object({ ready: z.boolean() }),
  'room:color': z.object({ color: ColorSchema }),
  /** Cosmetic only; the hat defaults to the skin's own colour when omitted. */
  'room:skin': z.object({ skin: SkinSchema, hat: HatSchema.optional() }),
  /** Host only. Starts the level for everyone in the party; guests being ready is optional. */
  'room:start': z.object({ levelId: z.string().min(1).max(16) }),
  /** Host only: the level currently highlighted on the map (null when not browsing), shown to guests as a live preview. */
  'room:browse': z.object({ levelId: z.string().min(1).max(16).nullable() }),
  /**
   * Host only, lobby only: drive the party's truck on the map to a spot on the road. `levelId` is set
   * when the spot is a level's pad (the server then uses that pad's exact position).
   */
  'room:drive': z.object({ at: RoadAtSchema, levelId: z.string().min(1).max(16).nullable() }),
  /** Guests only, lobby only: suggest a level to the host (null withdraws the suggestion). One per player. */
  'room:suggest': z.object({ levelId: z.string().min(1).max(16).nullable() }),
  /** Host only: end the party for everyone. */
  'room:close': z.object({}),
  'room:leave': z.object({}),
  /** Host only, in a running game: pause (true) or resume (false) the level for everyone. Guests get `notHost`. */
  'game:pause': z.object({ paused: z.boolean() }),
  /** The sender has closed the level's intro tutorial. The server starts the countdown once every connected player has. */
  'game:introDone': z.object({}),
  /**
   * Presentation only: this player has the lesson open again mid-match. The game keeps running for
   * everyone; the server just tells the room so an AFK bubble shows over the chef. Never reaches the engine.
   */
  'game:afk': z.object({ afk: z.boolean() }),
  'game:intent': IntentSchema,
  'game:emote': z.object({ emote: z.enum(EMOTES) }),
} as const;

export type ClientEvent = keyof typeof ClientMessages;
export type ClientPayload<E extends ClientEvent> = z.infer<(typeof ClientMessages)[E]>;

/** A player as everyone in the room sees them. Tokens are never broadcast. */
export interface PublicPlayer {
  seat: number;
  color: ChefColor;
  skin: ChefSkinId;
  hat: HatColorId;
  ready: boolean;
  connected: boolean;
}

/** What a seat looks like in game: seat colour (jacket) plus the cosmetic skin and hat. */
export interface SeatLook {
  color: ChefColor;
  skin: ChefSkinId;
  hat: HatColorId;
}

/** Where the party's truck is on the map (set by the host's `room:drive`). */
export interface TruckView {
  /** Road position in pad units; a whole number when the truck is at a level's pad. */
  at: number;
  /** The level whose pad the truck is driving to or parked at, or null for a spot between pads. */
  levelId: string | null;
}

/** A guest's suggested level, shown to the host on the map. */
export interface SuggestionView {
  seat: number;
  levelId: string;
}

export interface RoomView {
  code: string;
  hostSeat: number;
  phase: 'lobby' | 'playing';
  players: PublicPlayer[];
  /** The level the host has highlighted on the map right now, if any. Optional for older clients. */
  browsing?: string | null;
  /** The party's truck on the map; null until the host first drives. Optional for older clients. */
  truck?: TruckView | null;
  /** Level suggestions from guests (at most one per seat), cleared when a level starts. Optional for older clients. */
  suggestions?: SuggestionView[];
}

/** Why a party ended: the host closed it, or nobody came back within the reconnect window. */
export type RoomClosedReason = 'host' | 'expired';

export type ErrorCode =
  | 'invalid'
  | 'rateLimited'
  | 'roomNotFound'
  | 'roomFull'
  | 'colorTaken'
  | 'notHost'
  | 'notReady'
  | 'notInRoom'
  | 'alreadyPlaying'
  | 'unknownLevel'
  | 'notGuest'
  /** The phone's content version differs from the server's: the app needs an update (or a refresh). */
  | 'contentMismatch';

/**
 * Server to client payloads, keyed by event name. Not validated with Zod on the server (it
 * produces them), but typed here so both sides agree.
 */
export interface ServerMessages {
  'room:state': RoomView;
  /** Sent to one socket: which seat (chef index) it controls. */
  'room:joined': { code: string; seat: number };
  /** The party is gone: the room no longer exists and the socket has left it. */
  'room:closed': { reason: RoomClosedReason };
  /**
   * countdownMs: time left before the first tick (less than 3 s for a phone rejoining).
   * hold: the server is waiting for every player to close the level's intro tutorial; the countdown
   * does not run until `game:go`. Absent from older servers (no hold).
   */
  'game:start': { levelId: string; seed: number; players: number; countdownMs: number; looks?: SeatLook[]; hold?: boolean };
  /** Sent once every connected player closed the intro (or the hold timed out): the countdown starts now. Only follows a `game:start` with `hold: true`. */
  'game:go': { countdownMs: number };
  /** A seat opened or closed its lesson mid-match (presentation only). Also sent for every AFK seat to a phone that rejoins. */
  'game:afk': { seat: number; afk: boolean };
  /** The host paused or resumed the level. Also sent to a phone that rejoins a paused game. */
  'game:paused': { paused: boolean };
  /** Full engine state, 10 times per second. */
  'game:snapshot': { tick: number; state: unknown };
  'game:events': { tick: number; events: unknown[] };
  'game:emote': { seat: number; emote: Emote };
  error: { code: ErrorCode };
}

/**
 * Turn a validated intent into an engine command for a seat.
 * @param intent - what the player asked for
 * @param chef - the sender's seat, decided by the server
 * @returns the engine command
 */
export function intentToCommand(intent: Intent, chef: number): Command {
  switch (intent.type) {
    case 'tapStation':
      return { type: 'tapStation', chef, stationId: intent.stationId };
    case 'tapFloor':
      return { type: 'tapFloor', chef, to: intent.to };
    case 'clearQueue':
      return { type: 'clearQueue', chef };
    case 'dash':
      return { type: 'dash', chef, to: intent.to };
  }
}
