/**
 * Postcard: the shareable picture of the player's truck, chefs and stars. Presentation only:
 * nothing here is read by the engine or the server. Everything below is data plus a few pure
 * functions (frame choice, chef poses, caption), so the choices are deterministic and tested.
 * The picture itself is drawn on the device (apps/web/src/features/postcard); no image or
 * personal data is ever stored or uploaded.
 */
import { getLevel } from './levels.js';
import { getLevelEnv } from './envs.js';
import { districtOfLevel } from './districts.js';
import type { SceneryKind } from './envs.js';
import type { ChefSkinId, HatColorId } from './skins.js';

/** Pixel size of the finished PNG. Portrait 4:5, the size most share targets show uncropped. */
export const POSTCARD_SIZE = { width: 1080, height: 1350 } as const;

/** Most chefs one postcard shows (a full party). */
export const POSTCARD_MAX_CHEFS = 4;

/** Frames, in the order the player cycles through them. */
export const POSTCARD_FRAME_IDS = ['stamp', 'ticket', 'sunburst'] as const;
export type PostcardFrameId = (typeof POSTCARD_FRAME_IDS)[number];

/** How one frame is drawn. Colours are CSS strings so this stays free of any drawing library. */
export interface PostcardFrameDef {
  id: PostcardFrameId;
  /** Spoken name for the frame button (never shown as text on the card). */
  label: string;
  /** Border thickness in px of the finished picture. */
  border: number;
  /** Outer paper colour and the thin inner line. */
  paper: string;
  line: string;
  /** Edge style: perforated stamp edge, straight ticket edge, or rays behind the truck. */
  edge: 'perforated' | 'straight' | 'rays';
}

export const POSTCARD_FRAMES: Record<PostcardFrameId, PostcardFrameDef> = {
  stamp: { id: 'stamp', label: 'Stamp frame', border: 64, paper: '#F6F1E6', line: '#1D2B4F', edge: 'perforated' },
  ticket: { id: 'ticket', label: 'Ticket frame', border: 48, paper: '#1D2B4F', line: '#F4B23E', edge: 'straight' },
  sunburst: { id: 'sunburst', label: 'Sunburst frame', border: 56, paper: '#F26B3A', line: '#F6F1E6', edge: 'rays' },
};

/** Frame a stop gets when the player has not chosen one. A perfect run always gets the sunburst. */
export const FRAME_BY_SCENERY: Record<SceneryKind, PostcardFrameId> = {
  officePark: 'stamp',
  boulevard: 'ticket',
  cityStreet: 'stamp',
  nightMarket: 'ticket',
};

/** Emblem inside the stamp badge, by stop scenery. Drawn as simple shapes, no words. */
export type StampEmblem = 'sun' | 'wave' | 'tower' | 'moon';
export const EMBLEM_BY_SCENERY: Record<SceneryKind, StampEmblem> = { officePark: 'sun', boulevard: 'wave', cityStreet: 'tower', nightMarket: 'moon' };

/**
 * Emblem by district region, so a whole district shares one badge. Regions not listed fall back
 * to the level's scenery emblem above (a new district needs no entry to work).
 */
export const EMBLEM_BY_REGION: Readonly<Record<string, StampEmblem>> = { office: 'sun', beach: 'wave', whiteCity: 'tower', market: 'moon', festival: 'sun' };

/** Badge outline by stars earned: more stars, more points on the edge. */
export type StampShape = 'plain' | 'round' | 'scallop' | 'burst';
export const STAMP_SHAPE_BY_STARS: readonly StampShape[] = ['plain', 'round', 'scallop', 'burst'];

/** What the stamp shows. */
export interface StampData {
  shape: StampShape;
  emblem: StampEmblem;
}

/** The poses a chef can strike. All are whole-body (yaw, lean, hop); the chef model itself is static. */
export interface ChefPose {
  /** Horizontal slot, -1 (left) to 1 (right), already spread so chefs never overlap. */
  x: number;
  /** Depth row: 0 stands in front, 1 a step behind (used when more than two chefs). */
  row: 0 | 1;
  /** Turn about the vertical axis, radians (0 faces the camera). */
  yaw: number;
  /** Sideways lean, radians. */
  lean: number;
  /** Lift off the ground in chef units (a hop). */
  hop: number;
}

/** Everything the drawing code needs about one chef: the colours and skin from the run. */
export interface PostcardChef {
  /** Jacket colour as a CSS hex (the seat colour). */
  jacket: string;
  skin: ChefSkinId;
  hat: HatColorId;
}

/** What the postcard is about. */
export interface PostcardSpec {
  levelId: string;
  stars: number;
  /** Run seed (or a stable hash when none exists), so the same run makes the same postcard. */
  seed: number;
  /** How many times the player pressed Retake; each one is a new deterministic pose set. */
  retake: number;
  frame: PostcardFrameId;
}

/**
 * 32-bit mix of two integers. Not an engine RNG: it only seeds cosmetic choices, never rules.
 * @param a - first integer
 * @param b - second integer
 * @returns an unsigned 32-bit hash
 */
export function mixSeed(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * Hash a string to a seed, for stops that have no run seed (the map).
 * @param text - any string, e.g. a level id
 * @returns an unsigned 32-bit hash
 */
export function seedFromText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

/**
 * Small deterministic generator (mulberry32) for pose picks.
 * @param seed - start state
 * @returns a function giving floats in [0, 1)
 */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The frame to start on: the player's saved choice if any, else by stars and stop.
 * @param levelId - the stop
 * @param stars - stars earned (0-3)
 * @param saved - the frame the player chose last time, or null
 * @returns a frame id
 */
export function pickFrame(levelId: string, stars: number, saved: PostcardFrameId | null): PostcardFrameId {
  if (saved) return saved;
  if (stars >= 3) return 'sunburst';
  return FRAME_BY_SCENERY[getLevelEnv(levelId).scenery];
}

/**
 * The next frame in the cycle.
 * @param current - frame now shown
 * @returns the following frame id, wrapping around
 */
export function nextFrame(current: PostcardFrameId): PostcardFrameId {
  const i = POSTCARD_FRAME_IDS.indexOf(current);
  return POSTCARD_FRAME_IDS[(i + 1) % POSTCARD_FRAME_IDS.length]!;
}

/**
 * Choose where and how each chef stands. Deterministic in (seed, retake, count), so a retake is
 * reproducible and testable. Slots are spread evenly with a small jitter, then shuffled so the
 * first seat is not always on the left. With 3+ chefs the outer ones stand a row back.
 * @param seed - run seed
 * @param retake - retake counter, 0 for the first picture
 * @param count - number of chefs (clamped to 1..POSTCARD_MAX_CHEFS)
 * @returns one pose per chef, in seat order
 */
export function choosePoses(seed: number, retake: number, count: number): ChefPose[] {
  const n = Math.max(1, Math.min(POSTCARD_MAX_CHEFS, Math.floor(count)));
  const r = rng(mixSeed(seed, retake + 1));
  const slots = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -1 + (2 * i) / (n - 1)));
  // Fisher-Yates with the same generator.
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  return slots.map((x) => {
    const outer = n >= 3 && Math.abs(x) > 0.5;
    const hopping = r() < 0.4;
    return {
      x: x * (n === 1 ? 0 : 0.82) + (r() - 0.5) * 0.06,
      row: outer ? 1 : 0,
      // Chefs look slightly toward the middle, so the group reads as a group.
      yaw: (-Math.sign(x) * 0.25 + (r() - 0.5) * 0.35) * (n === 1 ? 0.4 : 1),
      lean: (r() - 0.5) * 0.16,
      hop: hopping ? 0.12 + r() * 0.12 : 0,
    };
  });
}

/**
 * The stop's display name: its district's name ("Office Park"), so every level of a district
 * shares one name. A level no district lists falls back to the part of its own name before the
 * colon.
 * @param levelId - the stop
 * @returns the name printed on the card
 */
export function stopName(levelId: string): string {
  const district = districtOfLevel(levelId);
  if (district) return district.name;
  const full = getLevel(levelId).name;
  return full.split(':')[0]!.trim();
}

/**
 * Data for the wordless badge.
 * @param levelId - the stop
 * @param stars - stars earned (0-3)
 * @returns its shape and emblem
 */
export function stampFor(levelId: string, stars: number): StampData {
  const s = Math.max(0, Math.min(3, Math.floor(stars)));
  const region = districtOfLevel(levelId)?.region;
  const emblem = (region !== undefined ? EMBLEM_BY_REGION[region] : undefined) ?? EMBLEM_BY_SCENERY[getLevelEnv(levelId).scenery];
  return { shape: STAMP_SHAPE_BY_STARS[s]!, emblem };
}

/**
 * Alt text for the picture, built from data only (no names).
 * @param levelId - the stop
 * @param stars - stars earned (0-3)
 * @param chefs - number of chefs in the picture
 * @returns a one-sentence description
 */
export function postcardAlt(levelId: string, stars: number, chefs: number): string {
  const s = Math.max(0, Math.min(3, Math.floor(stars)));
  const who = chefs === 1 ? '1 chef' : `${chefs} chefs`;
  return `Postcard of the Loco Hatch food truck at ${stopName(levelId)} with ${who} and ${s} of 3 stars.`;
}

/**
 * File name for a saved or shared postcard. Carries only the stop number, never a player name.
 * @param levelId - the stop
 * @returns e.g. "loco-hatch-stop-1.png"
 */
export function postcardFileName(levelId: string): string {
  return `loco-hatch-stop-${levelId.replace(/[^a-z0-9]/gi, '') || 'x'}.png`;
}
