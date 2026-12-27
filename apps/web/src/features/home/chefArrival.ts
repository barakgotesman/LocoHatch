/**
 * The title-screen chef's arrival: he drives the truck in, then gets out of the driver's seat,
 * walks through the cab into the kitchen and turns to face the customers. All positions are in
 * the truck's own frame (+z is forward, +x is the serving-hatch side the camera sees), and the
 * chef's group origin is his feet. Kept as a pure function of time so it can be tested without
 * three.js.
 */

/** Where the chef stands in the kitchen, behind the serving hatch. */
export const CHEF_KITCHEN: readonly [number, number, number] = [0.05, 0.7, -0.5];
/** Yaw that faces +x, the hatch and the customers. */
export const FACE_HATCH = Math.PI / 2;

/** One pose along the way: seconds since the truck stopped, where he is, which way he faces, and whether his feet are moving. */
interface Key {
  t: number;
  pos: readonly [number, number, number];
  yaw: number;
  walking: boolean;
}

/**
 * The route. He sits low at the wheel (y 0.38) so his head stays under the cab roof and he shows
 * through the side window as a driver; after the stop he turns round in the seat, crouches
 * through the cab, passes behind the post between the cab and the box (hidden from the camera),
 * stands up in the kitchen and turns to face the hatch.
 */
const ROUTE: readonly Key[] = [
  { t: 0, pos: [-0.3, 0.38, 0.95], yaw: 0, walking: false },
  { t: 0.5, pos: [-0.3, 0.5, 0.9], yaw: Math.PI, walking: false },
  { t: 1.3, pos: [-0.05, 0.5, 0.5], yaw: Math.PI, walking: true },
  { t: 1.8, pos: [0.05, 0.7, 0.05], yaw: Math.PI, walking: true },
  { t: 2.4, pos: CHEF_KITCHEN, yaw: Math.PI, walking: true },
  { t: 2.9, pos: CHEF_KITCHEN, yaw: FACE_HATCH, walking: false },
];

/** Seconds after the truck stops at which the chef is in the kitchen, facing the hatch. */
export const CHEF_ARRIVAL_SEC = ROUTE[ROUTE.length - 1]?.t ?? 0;

/** Steps and sway: footfalls per second, bob height and side roll while walking; the sway of a driver on a bumpy road. */
const STEP_RATE = 7;
const STEP_BOB = 0.03;
const STEP_ROLL = 0.05;
const DRIVE_SWAY = 0.025;
const DRIVE_SWAY_RATE = 5;

/** What the chef's group should be set to this frame. */
export interface ChefPose {
  x: number;
  y: number;
  z: number;
  /** Yaw of the chef's own body. */
  yaw: number;
  /** Side roll, radians (a footfall, or the sway of the road). */
  roll: number;
}

/**
 * Smooth 0..1 ease in and out.
 * @param x - 0..1
 * @returns the eased value
 */
function smooth(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/**
 * The chef's pose.
 * @param since - seconds since the truck stopped; negative while it is still driving in
 * @param clock - running time in seconds, for the sway and the footfalls
 * @param out - written and returned, so a frame loop allocates nothing
 * @returns `out`
 */
export function chefPose(since: number, clock: number, out: ChefPose): ChefPose {
  const first = ROUTE[0];
  const last = ROUTE[ROUTE.length - 1];
  if (!first || !last) return out;
  if (since <= 0) {
    // Driving: seated, swaying a little with the road.
    out.x = first.pos[0];
    out.y = first.pos[1];
    out.z = first.pos[2];
    out.yaw = first.yaw;
    out.roll = Math.sin(clock * DRIVE_SWAY_RATE) * DRIVE_SWAY;
    return out;
  }
  if (since >= last.t) {
    out.x = last.pos[0];
    out.y = last.pos[1];
    out.z = last.pos[2];
    out.yaw = last.yaw;
    out.roll = 0;
    return out;
  }
  let i = 0;
  while (i < ROUTE.length - 2 && since > (ROUTE[i + 1]?.t ?? Infinity)) i += 1;
  const a = ROUTE[i] ?? first;
  const b = ROUTE[i + 1] ?? last;
  const k = smooth((since - a.t) / (b.t - a.t));
  out.x = a.pos[0] + (b.pos[0] - a.pos[0]) * k;
  out.y = a.pos[1] + (b.pos[1] - a.pos[1]) * k;
  out.z = a.pos[2] + (b.pos[2] - a.pos[2]) * k;
  out.yaw = a.yaw + (b.yaw - a.yaw) * k;
  out.roll = 0;
  if (a.walking && b.walking) {
    // Feet down on every beat: the body rises and falls, and rolls from side to side.
    const phase = since * STEP_RATE;
    out.y += Math.abs(Math.sin(phase)) * STEP_BOB;
    out.roll = Math.sin(phase) * STEP_ROLL;
  }
  return out;
}
