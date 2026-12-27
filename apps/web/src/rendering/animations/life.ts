/**
 * Chef "life": the layer that makes a chef feel alive on top of the work poses (pose.ts). Pure
 * functions over caller-owned objects, so the render loop allocates nothing and every behaviour
 * can be unit tested. Cosmetic only: it reads what the chef is doing and what just happened, and
 * writes offsets for the body, head, eyes and appendage. It never touches game state.
 *
 * Layers, bottom to top (see docs/decisions/0004-chef-animation-layers.md):
 * 1 engine position and heading, 2 work pose (walk, reach, chop, refuse), 3 life (breathing,
 * weight shift, idle variants, reactions), 4 look (gaze, blink), 5 secondary motion (springs for
 * the head and the swinging appendage), 6 per-skin character (SKIN_LIFE).
 */
import type { ChefSkinId } from '@loco/shared';
import { decoRandom } from '../models/build';
import { clamp01 } from './timing';

/** One blink, closing and opening again. */
const BLINK_MS = 140;
/** Longest gap of idle standing before a variant (stretch, brow wipe...) may start. */
const IDLE_BEFORE_VARIANT_MS = 5000;
/** How long each kind of idle variant lasts, ms. */
const VARIANT_MS = [1300, 1400, 1500, 1200, 1600] as const;
/** Reactions, ms. */
export const REACT_MS = { cheer: 750, wince: 700 } as const;
/** Farthest the head may turn, radians, and how far the eyes may slide (model units). */
const HEAD_YAW_MAX = 0.7;
const EYE_SLIDE_X = 0.032;
const EYE_SLIDE_Y = 0.02;

/** Per-skin personality. All values are multipliers or small amounts, tuned to read from above. */
export interface SkinLife {
  /** Gentle floating bob added all the time (astronaut). */
  float: number;
  /** Eyes never open fully: 1 is normal, lower squints (pirate). */
  openMax: number;
  /** Appendage swing multiplier. */
  swing: number;
  /** Head lag multiplier: how much the hat sways behind the body. */
  hatSway: number;
}

export const SKIN_LIFE: Record<ChefSkinId, SkinLife> = {
  classic: { float: 0, openMax: 1, swing: 1, hatSway: 1.2 },
  mexican: { float: 0, openMax: 1, swing: 1.2, hatSway: 1.5 },
  pirate: { float: 0, openMax: 0.82, swing: 1.2, hatSway: 1 },
  sushi: { float: 0, openMax: 1, swing: 1.3, hatSway: 1.1 },
  pizzaiolo: { float: 0, openMax: 1, swing: 0.9, hatSway: 0.7 },
  viking: { float: 0, openMax: 1, swing: 1.1, hatSway: 0.6 },
  astronaut: { float: 0.03, openMax: 1, swing: 1.4, hatSway: 0.8 },
  robot: { float: 0, openMax: 1, swing: 1.5, hatSway: 0.3 },
  cowboy: { float: 0, openMax: 1, swing: 1.2, hatSway: 1 },
  shihtzu: { float: 0, openMax: 1, swing: 1.6, hatSway: 1.3 },
};

/** Which skin-specific idle act runs as variant 4. */
const SPECIAL_ACT: Record<ChefSkinId, string> = {
  classic: 'kiss',
  mexican: 'twirl',
  pirate: 'spyglass',
  sushi: 'bow',
  pizzaiolo: 'kiss',
  viking: 'roar',
  astronaut: 'float',
  robot: 'glitch',
  cowboy: 'tip',
  shihtzu: 'tilt',
};

/** What a chef is doing and what just happened to it, written by the caller each frame. */
export interface LifeInput {
  now: number;
  dtMs: number;
  moving: boolean;
  dashing: boolean;
  /** Chopping, reaching or otherwise busy at a station. */
  working: boolean;
  /** Where to look, relative to the chef's facing (radians), while busy; 0 is straight ahead. */
  lookYaw: number;
  /** Relative yaw to the serving hatch and to the nearest teammate; NaN when there is none. */
  hatchYaw: number;
  mateYaw: number;
  /** Something to watch right now (a swipe, a neighbour), relative yaw; NaN when nothing in particular. */
  attention: number;
  /** 0..1: how worried the kitchen is (a customer is about to leave). */
  impatience: number;
  /** When the last happy and unhappy moments began, ms; very old when none. */
  cheerAt: number;
  winceAt: number;
  /** The level ended with the best result: celebrate. */
  celebrating: boolean;
  /** Body pose of this frame (layer 2), for velocity-driven secondary motion. */
  poseBob: number;
  poseLean: number;
  poseRoll: number;
  skin: ChefSkinId;
  reduced: boolean;
  /** Low-end device: no variants, no springs. */
  lite: boolean;
}

/** Offsets to add on top of the work pose, written by `stepLife`. Angles in radians. */
export interface LifeOut {
  bodyY: number;
  lean: number;
  roll: number;
  twist: number;
  scaleY: number;
  scaleXZ: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** Eye slide in model units, and eyelid openness 0..1, and eye size. */
  eyeX: number;
  eyeY: number;
  eyeOpen: number;
  eyeSize: number;
  /** Appendage swing around x and z. */
  appX: number;
  appZ: number;
  /** A cheer or wince just started this frame (for one-shot particles). */
  winceStarted: boolean;
  cheerStarted: boolean;
}

/** Per-chef memory. */
export interface LifeState {
  rnd: () => number;
  phase: number;
  nextBlinkAt: number;
  blinkAt: number;
  nextSaccadeAt: number;
  tYaw: number;
  tPitch: number;
  eyeYaw: number;
  eyePitch: number;
  headYaw: number;
  headPitch: number;
  idleSince: number;
  nextVariantAt: number;
  variant: number;
  variantAt: number;
  wasMoving: boolean;
  startAt: number;
  stopAt: number;
  celebAt: number;
  seenCheer: number;
  seenWince: number;
  prevBob: number;
  prevLean: number;
  prevRoll: number;
  prevNow: number;
  /** Springs: appendage x and z and head pitch and roll, each position and velocity. */
  ax: number;
  avx: number;
  az: number;
  avz: number;
  hx: number;
  hvx: number;
  hz: number;
  hvz: number;
  idleW: number;
}

const NEVER = -1e9;

/**
 * Fresh memory for one chef. Seeded, so chefs are never in sync and a replay looks the same.
 * @param seed - any integer; use the chef index plus a per-game number
 * @returns the state
 */
export function createLife(seed: number): LifeState {
  const rnd = decoRandom(seed * 7919 + 13);
  return {
    rnd,
    phase: rnd() * Math.PI * 2,
    nextBlinkAt: 600 + rnd() * 2500,
    blinkAt: NEVER,
    nextSaccadeAt: 0,
    tYaw: 0,
    tPitch: 0,
    eyeYaw: 0,
    eyePitch: 0,
    headYaw: 0,
    headPitch: 0,
    idleSince: 0,
    nextVariantAt: 0,
    variant: -1,
    variantAt: NEVER,
    wasMoving: false,
    startAt: NEVER,
    stopAt: NEVER,
    celebAt: NEVER,
    seenCheer: NEVER,
    seenWince: NEVER,
    prevBob: 0,
    prevLean: 0,
    prevRoll: 0,
    prevNow: NaN,
    ax: 0,
    avx: 0,
    az: 0,
    avz: 0,
    hx: 0,
    hvx: 0,
    hz: 0,
    hvz: 0,
    idleW: 1,
  };
}

/**
 * An input object at rest, to be reused every frame.
 * @returns the input
 */
export function restInput(): LifeInput {
  return {
    now: 0,
    dtMs: 16,
    moving: false,
    dashing: false,
    working: false,
    lookYaw: 0,
    hatchYaw: NaN,
    mateYaw: NaN,
    attention: NaN,
    impatience: 0,
    cheerAt: NEVER,
    winceAt: NEVER,
    celebrating: false,
    poseBob: 0,
    poseLean: 0,
    poseRoll: 0,
    skin: 'classic',
    reduced: false,
    lite: false,
  };
}

/**
 * An output object at rest, to be reused every frame.
 * @returns the output
 */
export function restOut(): LifeOut {
  return {
    bodyY: 0,
    lean: 0,
    roll: 0,
    twist: 0,
    scaleY: 1,
    scaleXZ: 1,
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    eyeX: 0,
    eyeY: 0,
    eyeOpen: 1,
    eyeSize: 1,
    appX: 0,
    appZ: 0,
    winceStarted: false,
    cheerStarted: false,
  };
}

/**
 * Clamp to a symmetric range.
 * @param v - value
 * @param m - limit
 * @returns v within -m..m
 */
function sym(v: number, m: number): number {
  return v < -m ? -m : v > m ? m : v;
}

/**
 * Wrap an angle to -PI..PI.
 * @param a - radians
 * @returns the equivalent short angle
 */
export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Eyelid openness during a blink: 1 open, dipping to near 0 and back.
 * @param since - ms since the blink began
 * @returns 0.06..1
 */
export function blinkOpen(since: number): number {
  if (since < 0 || since >= BLINK_MS) return 1;
  return Math.max(0.06, Math.abs(1 - (2 * since) / BLINK_MS));
}

/**
 * Add one idle act to the output.
 * @param i - input
 * @param o - output being built
 * @param act - which act: stretch, brow, peek, tap, or the skin's special
 * @param p - 0..1 through the act
 */
function applyAct(i: LifeInput, o: LifeOut, act: string, p: number): void {
  const arc = Math.sin(Math.PI * p);
  switch (act) {
    case 'stretch':
      o.scaleY += 0.07 * arc;
      o.lean -= 0.18 * arc;
      o.headPitch -= 0.3 * arc;
      break;
    case 'brow':
      o.headRoll += 0.22 * arc;
      o.roll += 0.06 * arc;
      o.eyeOpen *= 1 - 0.5 * arc;
      break;
    case 'peek':
      o.headYaw += (Number.isNaN(i.hatchYaw) ? 0.8 : sym(i.hatchYaw, 0.9)) * arc;
      o.lean += 0.06 * arc;
      break;
    case 'tap':
      o.bodyY += 0.03 * Math.max(0, Math.sin(p * Math.PI * 8));
      break;
    case 'kiss':
      o.headPitch -= 0.18 * arc;
      o.headRoll += 0.14 * arc;
      o.lean -= 0.06 * arc;
      o.bodyY += 0.06 * Math.max(0, Math.sin(p * Math.PI * 2 - Math.PI * 0.5)) * (p > 0.7 ? 1 : 0);
      break;
    case 'twirl':
      // Twirling the moustache: a quick wiggle of the head.
      o.headRoll += 0.2 * Math.sin(p * Math.PI * 6) * arc;
      o.twist += 0.1 * Math.sin(p * Math.PI * 3) * arc;
      break;
    case 'spyglass':
      o.eyeOpen *= 1 - 0.55 * arc;
      o.headYaw += 0.5 * Math.sin(p * Math.PI * 2);
      o.headRoll += 0.1 * arc;
      break;
    case 'bow':
      o.lean += 0.5 * Math.sqrt(arc);
      o.headPitch += 0.25 * arc;
      break;
    case 'roar':
      o.scaleXZ += 0.06 * Math.max(0, Math.sin(p * Math.PI * 4));
      o.headPitch -= 0.28 * arc;
      o.eyeSize *= 1 + 0.15 * arc;
      break;
    case 'float':
      o.bodyY += 0.13 * arc;
      o.twist += 0.35 * Math.sin(p * Math.PI * 2);
      break;
    case 'glitch':
      // A short fit: the head jitters and the eye lights flicker.
      if (p < 0.55) {
        o.headYaw += 0.16 * (Math.floor(p * 40) % 2 === 0 ? 1 : -1);
        o.eyeOpen *= Math.floor(p * 14) % 2 === 0 ? 1 : 0.12;
      }
      break;
    case 'tilt':
      // The classic curious dog head tilt, held, with a little perk of the eyes.
      o.headRoll += 0.38 * arc;
      o.headPitch -= 0.08 * arc;
      o.eyeSize *= 1 + 0.1 * arc;
      break;
    case 'tip':
      // Tipping the hat: nod down and hold.
      o.headPitch += 0.32 * Math.min(1, p * 4) * (1 - clamp01((p - 0.7) / 0.3));
      o.headRoll += 0.1 * arc;
      break;
  }
}

const ACTS = ['stretch', 'brow', 'peek', 'tap'] as const;

/**
 * Advance one chef's life by a frame.
 * @param s - chef memory, updated
 * @param i - what the chef is doing
 * @param o - offsets to apply, overwritten
 */
export function stepLife(s: LifeState, i: LifeInput, o: LifeOut): void {
  const now = i.now;
  const dt = Number.isNaN(s.prevNow) ? 16 : Math.min(50, Math.max(1, now - s.prevNow));
  s.prevNow = now;
  const sec = dt / 1000;
  const skin = SKIN_LIFE[i.skin] ?? SKIN_LIFE.classic;
  o.bodyY = 0;
  o.lean = 0;
  o.roll = 0;
  o.twist = 0;
  o.scaleY = 1;
  o.scaleXZ = 1;
  o.headYaw = 0;
  o.headPitch = 0;
  o.headRoll = 0;
  o.eyeX = 0;
  o.eyeY = 0;
  o.eyeOpen = 1;
  o.eyeSize = 1;
  o.appX = 0;
  o.appZ = 0;
  o.winceStarted = false;
  o.cheerStarted = false;

  // Blink: every 2-5 s, sometimes twice in a row. Allowed under reduced motion (it is the cue
  // that someone is home) together with a very slow breath.
  if (now >= s.nextBlinkAt) {
    s.blinkAt = now;
    s.nextBlinkAt = now + 2000 + s.rnd() * 3000;
    if (s.rnd() < 0.18) s.nextBlinkAt = now + BLINK_MS * 2.2;
  }
  o.eyeOpen = Math.min(skin.openMax, blinkOpen(now - s.blinkAt));
  if (i.reduced) {
    o.scaleY = 1 + 0.008 * Math.sin((now / 6000) * Math.PI * 2 + s.phase);
    return;
  }

  const busy = i.moving || i.working;
  const idleTarget = busy ? 0 : 1;
  s.idleW += (idleTarget - s.idleW) * (1 - Math.exp(-dt / 250));
  if (busy) {
    s.idleSince = now;
    s.variant = -1;
  }
  if (s.nextVariantAt === 0) s.nextVariantAt = now + IDLE_BEFORE_VARIANT_MS + s.rnd() * 4000;

  // Reactions begin: remember the moment so one-shots (particles, spring kicks) fire once.
  if (i.cheerAt > s.seenCheer) {
    s.seenCheer = i.cheerAt;
    o.cheerStarted = true;
    s.hvx += 4;
    s.avx += 4 * 1.5;
  }
  if (i.winceAt > s.seenWince) {
    s.seenWince = i.winceAt;
    o.winceStarted = true;
    s.hvx -= 3;
    s.avx -= 3 * 1.5;
  }

  // Start and stop of walking: a small hop and a settle.
  if (i.moving && !s.wasMoving) {
    s.startAt = now;
    s.hvx += 2.5;
    s.avx += 2.5 * 1.5;
  }
  if (!i.moving && s.wasMoving) {
    s.stopAt = now;
    s.hvx -= 2;
    s.avx -= 2 * 1.5;
  }
  s.wasMoving = i.moving;
  const hop = clamp01((now - s.startAt) / 190);
  if (hop < 1) {
    o.bodyY += 0.07 * Math.sin(Math.PI * hop);
    o.lean += 0.08 * Math.sin(Math.PI * hop);
  }
  const settle = clamp01((now - s.stopAt) / 340);
  if (settle < 1 && !i.working) {
    o.scaleY -= 0.06 * Math.sin(settle * Math.PI * 2) * (1 - settle);
    o.lean -= 0.04 * (1 - settle);
  }

  // Breathing and weight shift, mostly when standing; a chest rise and shoulder lift.
  const breath = Math.sin((now / 3300) * Math.PI * 2 + s.phase);
  o.scaleY += 0.014 * breath;
  o.scaleXZ -= 0.007 * breath;
  const w = s.idleW;
  o.roll += w * 0.03 * Math.sin((now / 5200) * Math.PI * 2 + s.phase * 1.7);
  o.headRoll += w * 0.05 * Math.sin((now / 4100) * Math.PI * 2 + s.phase * 0.6);
  o.bodyY += skin.float * (1 + Math.sin((now / 900) * Math.PI * 2 * 0.5 + s.phase));
  if (i.moving) {
    // Head counter-sways against the step, so the walk is not a rigid block.
    o.headRoll -= 0.05 * Math.sin(now * 0.014);
    o.headPitch += 0.03 * Math.cos(now * 0.028);
  }

  // Idle acts after a few seconds of standing, at seeded times so chefs are never in sync.
  if (!i.lite && !busy && s.variant < 0 && now - s.idleSince > IDLE_BEFORE_VARIANT_MS && now >= s.nextVariantAt) {
    s.variant = Math.floor(s.rnd() * 5);
    s.variantAt = now;
    s.nextVariantAt = now + 6000 + s.rnd() * 7000;
  }
  if (s.variant >= 0) {
    const p = (now - s.variantAt) / VARIANT_MS[s.variant]!;
    if (p >= 1) s.variant = -1;
    else applyAct(i, o, s.variant < 4 ? ACTS[s.variant]! : SPECIAL_ACT[i.skin], p);
  }

  // Reactions.
  const cheer = (now - i.cheerAt) / REACT_MS.cheer;
  if (cheer >= 0 && cheer < 1) {
    o.bodyY += 0.2 * Math.abs(Math.sin(cheer * Math.PI * 2)) * (1 - cheer * 0.5);
    o.scaleY -= 0.05 * Math.max(0, Math.cos(cheer * Math.PI * 2 + Math.PI)) * (1 - cheer);
    o.headPitch -= 0.2 * Math.sin(Math.PI * cheer);
    o.eyeSize *= 1 + 0.3 * Math.min(1, (1 - cheer) * 3);
    o.eyeOpen = Math.max(o.eyeOpen, 0.9);
  }
  const wince = (now - i.winceAt) / REACT_MS.wince;
  if (wince >= 0 && wince < 1) {
    o.twist += Math.sin(wince * Math.PI * 6) * 0.25 * (1 - wince);
    o.scaleY -= 0.05 * Math.sin(Math.PI * wince);
    o.headPitch += 0.25 * (1 - wince);
    o.eyeOpen *= 0.3 + 0.7 * clamp01((wince - 0.75) * 4);
  }
  if (i.impatience > 0 && !i.working) o.bodyY += 0.025 * i.impatience * Math.max(0, Math.sin(now / 85));
  if (i.celebrating) {
    if (s.celebAt === NEVER) s.celebAt = now;
    const ph = ((now - s.celebAt) / 620) % 1;
    o.bodyY += 0.2 * Math.abs(Math.sin(Math.PI * ph));
    o.roll += 0.09 * Math.sin(((now - s.celebAt) / 620) * Math.PI);
    o.eyeSize *= 1.25;
    o.eyeOpen = Math.max(o.eyeOpen, 0.9);
  }

  // Gaze: ahead while busy, otherwise glance around every 1-3 s, now and then at the hatch
  // (where the customers are) or at a teammate. Impatience makes the chef check the hatch.
  if (busy) {
    s.tYaw = i.lookYaw;
    s.tPitch = -0.1;
    s.nextSaccadeAt = now + 350;
  } else if (!Number.isNaN(i.attention)) {
    s.tYaw = sym(i.attention, 1.1);
    s.tPitch = -0.05;
    s.nextSaccadeAt = now + 400;
  } else if (now >= s.nextSaccadeAt) {
    const r = s.rnd();
    const hatch = !Number.isNaN(i.hatchYaw);
    if (hatch && (r < 0.3 || (i.impatience > 0.3 && r < 0.75))) s.tYaw = sym(i.hatchYaw, 1.1);
    else if (!Number.isNaN(i.mateYaw) && r < 0.5) s.tYaw = sym(i.mateYaw, 1.1);
    else s.tYaw = (s.rnd() - 0.5) * 1.6;
    s.tPitch = (s.rnd() - 0.5) * 0.4 - 0.05;
    s.nextSaccadeAt = now + (i.impatience > 0.3 ? 600 : 1000) + s.rnd() * (i.impatience > 0.3 ? 700 : 2000);
  }
  // Eyes jump fast (a saccade), the head follows slowly and takes about half of the turn.
  const ek = 1 - Math.exp(-dt / 45);
  const hk = 1 - Math.exp(-dt / 200);
  s.eyeYaw += (s.tYaw - s.eyeYaw) * ek;
  s.eyePitch += (s.tPitch - s.eyePitch) * ek;
  s.headYaw += (s.tYaw * 0.55 - s.headYaw) * hk;
  s.headPitch += (s.tPitch * 0.6 - s.headPitch) * hk;
  o.headYaw += sym(s.headYaw, HEAD_YAW_MAX);
  o.headPitch += s.headPitch;
  o.eyeX = (sym(s.eyeYaw - s.headYaw, 0.9) / 0.9) * EYE_SLIDE_X;
  o.eyeY = (sym(s.eyePitch - s.headPitch, 0.4) / 0.4) * EYE_SLIDE_Y;

  // Secondary motion: springs driven by how the body moved this frame. The head lags a little
  // (hat sway) and the appendage wobbles. Skipped on low-end devices.
  if (!i.lite) {
    const bob = i.poseBob + o.bodyY;
    const lean = i.poseLean + o.lean;
    const roll = i.poseRoll + o.roll;
    const dBob = (bob - s.prevBob) / sec;
    const dLean = (lean - s.prevLean) / sec;
    const dRoll = (roll - s.prevRoll) / sec;
    s.prevBob = bob;
    s.prevLean = lean;
    s.prevRoll = roll;
    const kx = -(dLean * 0.05 + dBob * 0.12);
    const kz = -dRoll * 0.07;
    s.avx += (120 * (kx - s.ax) - 6 * s.avx) * sec;
    s.ax = sym(s.ax + s.avx * sec, 0.9);
    s.avz += (120 * (kz - s.az) - 6 * s.avz) * sec;
    s.az = sym(s.az + s.avz * sec, 0.9);
    s.hvx += (160 * (kx * 0.5 - s.hx) - 11 * s.hvx) * sec;
    s.hx = sym(s.hx + s.hvx * sec, 0.5);
    s.hvz += (160 * (kz * 0.5 - s.hz) - 11 * s.hvz) * sec;
    s.hz = sym(s.hz + s.hvz * sec, 0.5);
    o.appX = s.ax * skin.swing;
    o.appZ = s.az * skin.swing;
    o.headPitch += s.hx * skin.hatSway * 0.4;
    o.headRoll += s.hz * skin.hatSway * 0.4;
  }
}
