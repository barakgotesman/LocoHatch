/**
 * Chef body poses as pure functions. Each writes into a caller-owned object so the render loop
 * never allocates. A pose is a cosmetic offset on top of the engine position, never a position.
 */
import { bump, stretchXZ } from './timing';

/** What the chef is doing this frame. Times are ms; `-1` means a one-shot is not running. */
export interface ChefPoseInput {
  now: number;
  moving: boolean;
  dashing: boolean;
  chopping: boolean;
  /** 0..1 through a grab or put-down, or -1. */
  reach: number;
  /** 0..1 through a refusal shake, or -1. */
  shake: number;
  reduced: boolean;
}

/** Offsets applied to the chef body group. Angles in radians. */
export interface ChefPose {
  bobY: number;
  /** Positive leans toward where the chef faces. */
  lean: number;
  roll: number;
  twist: number;
  scaleY: number;
  scaleXZ: number;
}

/**
 * A pose at rest, to initialise the reusable object.
 * @returns the rest pose
 */
export function restPose(): ChefPose {
  return { bobY: 0, lean: 0, roll: 0, twist: 0, scaleY: 1, scaleXZ: 1 };
}

/** Radians per ms of the walk cycle (two steps per cycle). */
const STEP_RATE = 0.014;

/**
 * Compose walking, chopping, reaching and shaking into one pose.
 * @param input - what the chef is doing
 * @param out - object to fill
 * @returns `out`
 */
export function chefPose(input: ChefPoseInput, out: ChefPose): ChefPose {
  out.bobY = 0;
  out.lean = 0;
  out.roll = 0;
  out.twist = 0;
  out.scaleY = 1;
  out.scaleXZ = 1;
  if (input.reduced) {
    // Still keep one quiet cue for actions: a small nod.
    if (input.reach >= 0) out.lean = 0.1 * bump(input.reach);
    return out;
  }
  if (input.moving) {
    const s = Math.sin(input.now * STEP_RATE);
    out.bobY = Math.abs(s) * 0.08;
    out.roll = s * 0.07;
    out.lean = input.dashing ? 0.38 : 0.16;
    // A slight stretch at the top of each step and squash on footfall.
    out.scaleY = 0.96 + Math.abs(s) * 0.07;
  } else if (input.chopping) {
    const s = Math.abs(Math.sin((input.now * Math.PI) / 220));
    out.lean = 0.2 + s * 0.08;
    out.bobY = s * 0.03;
  }
  if (input.reach >= 0) {
    const k = bump(input.reach);
    out.lean += 0.34 * k;
    out.scaleY *= 1 - 0.1 * k;
  }
  if (input.shake >= 0 && input.shake < 1) out.twist = Math.sin(input.shake * Math.PI * 6) * 0.35 * (1 - input.shake);
  out.scaleXZ = stretchXZ(out.scaleY);
  return out;
}

/**
 * Turn a heading toward a target the short way round, independent of frame rate.
 * @param current - current angle
 * @param target - wanted angle
 * @param dtMs - frame time
 * @returns the new angle
 */
export function turnToward(current: number, target: number, dtMs: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * (1 - Math.exp(-dtMs / 55));
}
