import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHEF_SKINS, hatHex } from '@loco/shared';
import type { ChefSkinId, HatColorId } from '@loco/shared';
import { cyl, dome, ring, rbox, shade, sphere } from './build';
import { BODY_AO, BOOT, EYE_Y, HEAD_R, HEAD_Y, RigBuilder, arms, boots, contrastColor, flap, head, mixColor, spike, torso } from './chefParts';
import type { PartName, Sink } from './chefParts';

/**
 * Chef skins as four merged, vertex-coloured parts: body, head (with hair and hat), eyes, and an
 * appendage that swings on its own (antenna, braids, feather...). Every skin shares the toy
 * proportions, origin, scale and facing of the original chef, so the walk, chop and carry poses
 * and the held-item anchor (1.6 above the feet) line up for all of them. Only the outfit, hat and
 * face accessories differ, and each reads from above as its own silhouette. Skins are cosmetic
 * and never read by rules.
 *
 * Each builder receives the seat's jacket colour (always visible, so seats stay distinguishable)
 * and the hat colour the player picked from the palette. Coordinates are in chef space (feet at
 * y = 0); the rig functions at the bottom shift head, eyes and appendage to their pivots.
 */

type SkinBuilder = (b: RigBuilder, jacket: string, hat: string) => void;

const WHITE = '#FFFFFF';
const BLACK_HAIR = '#1E1E24';
const MOUSTACHE = '#2A1A12';

/** Height of the neck: the head turns and tilts around this point. */
export const NECK_Y = 0.75;

/** Where each skin's appendage hangs from, in chef space. Swings are rotations around it. */
export const APP_PIVOT: Record<ChefSkinId, [number, number, number]> = {
  classic: [0, 1.25, 0],
  mexican: [0, 1.12, 0.4],
  pirate: [0.17, 1.24, -0.05],
  sushi: [0, 1.04, -0.27],
  pizzaiolo: [0, 0.9, -0.34],
  viking: [0, 0.8, 0.07],
  astronaut: [0.18, 1.25, -0.1],
  robot: [0, 1.2, 0],
  cowboy: [0.38, 1.12, 0.05],
  shihtzu: [0, 1.16, 0.04],
};

/**
 * Curly moustache: a pad above the mouth plus a curl on each side.
 * @param b - where to add it
 * @param color - hair colour
 * @param big - bigger handlebar curls
 */
function moustache(b: Sink, color: string, big: boolean): void {
  const z = HEAD_R * 0.94;
  const y = HEAD_Y - 0.045;
  for (const s of [-1, 1]) {
    b.add(sphere(0.06, 8, 6), color, { pos: [s * 0.06, y, z], scale: [1.5, 0.65, 0.7], rot: [0, 0, s * -0.25] });
    if (big) {
      const curl = new THREE.TorusGeometry(0.05, 0.02, 5, 9, Math.PI * 1.4);
      b.add(curl, color, { pos: [s * 0.17, y + 0.02, z - 0.04], rot: [0, 0, s > 0 ? 0.2 : Math.PI - 0.2] });
    } else {
      b.add(sphere(0.03, 6, 5), color, { pos: [s * 0.15, y + 0.025, z - 0.04] });
    }
  }
}

/**
 * Classic: the original chef with apron, neckerchief and a tall puffy toque in the hat colour.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - toque colour
 */
const classic: SkinBuilder = (b, jacket, hat) => {
  boots(b);
  torso(b, jacket);
  for (const dy of [0.5, 0.38]) b.add(sphere(0.022, 6, 5), WHITE, { pos: [-0.12, dy, 0.265] });
  // Apron: rounded panel with a pocket, and a neckerchief in the accent color.
  b.add(rbox(0.42, 0.4, 0.07, 0.035), WHITE, { pos: [0, 0.34, 0.24], rot: [0.08, 0, 0] });
  b.add(rbox(0.2, 0.1, 0.03, 0.015), '#D9E4F2', { pos: [0.05, 0.28, 0.285] });
  b.add(rbox(0.3, 0.05, 0.06, 0.02), '#FFD23F', { pos: [0, 0.6, 0.2] });
  b.add(cyl(0.1, 0.16, 0.12, 8), '#FFD23F', { pos: [0, 0.6, 0.16], rot: [0.6, 0, 0], scale: [1.3, 0.6, 0.6] });
  // Apron straps, waist tie and a spoon in the pocket.
  for (const x of [-0.13, 0.13]) b.add(rbox(0.04, 0.14, 0.03, 0.01), WHITE, { pos: [x, 0.59, 0.235], rot: [-0.35, 0, 0] });
  b.add(cyl(0.287, 0.287, 0.035, 18), '#D9E4F2', { pos: [0, 0.42, 0] });
  b.add(rbox(0.018, 0.13, 0.012, 0.004), '#A86F3A', { pos: [0.08, 0.34, 0.305] });
  b.add(sphere(0.026, 6, 5), '#A86F3A', { pos: [0.08, 0.41, 0.305], scale: [1, 1.3, 0.5] });
  arms(b, jacket);
  head(b);
  b.add(sphere(0.245, 14, 8), '#5A3A28', { pos: [0, 0.95, -0.035], scale: [1, 0.85, 1] });
  // Hat: band and puffy crown; the two pleat balls on top are the swinging part.
  b.add(cyl(0.235, 0.24, 0.1, 16), hat, { pos: [0, 1.1, 0] });
  b.add(sphere(0.27, 16, 10), hat, { pos: [0, 1.25, 0], scale: [1, 0.78, 1] });
  b.add(rbox(0.5, 0.035, 0.07, 0.015), jacket, { pos: [0, 1.07, 0] });
  b.use('app');
  b.add(sphere(0.11, 10, 8), hat, { pos: [0.1, 1.38, 0.02] });
  b.add(sphere(0.09, 10, 8), mixColor(hat, '#8890A0', 0.12), { pos: [-0.1, 1.37, -0.04] });
};

/**
 * Mexican chef: a huge sombrero that nearly hides the body from above, a striped poncho and a
 * big curly moustache; pom-poms dangle from the brim.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - sombrero colour
 */
const mexican: SkinBuilder = (b, jacket, hat) => {
  const trim = contrastColor(hat);
  boots(b);
  torso(b, jacket);
  // Poncho: a four-sided cape with its point to the front, striped in three colours.
  const poncho = (rTop: number, rBottom: number, h: number, y: number, color: string): void => {
    b.add(cyl(rTop, rBottom, h, 4), color, { pos: [0, y, 0] });
  };
  poncho(0.3, 0.55, 0.32, 0.62, '#F2C230');
  poncho(0.37, 0.43, 0.06, 0.64, '#E4553F');
  poncho(0.43, 0.49, 0.06, 0.55, '#3B8ED0');
  arms(b, jacket);
  head(b);
  b.add(sphere(0.245, 14, 8), '#3A2418', { pos: [0, 0.95, -0.04], scale: [1, 0.8, 1] });
  moustache(b, MOUSTACHE, true);
  // Sombrero: wide dished brim with a raised rim, tall crown and a patterned band.
  b.add(cyl(0.56, 0.5, 0.05, 24), hat, { pos: [0, 1.12, 0] });
  b.add(ring(0.54, 0.03, 24), trim, { pos: [0, 1.15, 0] });
  b.add(cyl(0.13, 0.2, 0.34, 14), hat, { pos: [0, 1.32, 0] });
  b.add(sphere(0.13, 12, 6), hat, { pos: [0, 1.49, 0], scale: [1, 0.55, 1] });
  b.add(cyl(0.205, 0.215, 0.07, 14), trim, { pos: [0, 1.2, 0] });
  // Pom-poms hanging off the front edge of the brim.
  b.use('app');
  for (const a of [-0.7, 0, 0.7]) {
    b.add(sphere(0.05, 7, 5), trim, { pos: [Math.sin(a) * 0.55, 1.06, Math.cos(a) * 0.55] });
  }
};

/**
 * Pirate cook: tricorn with a skull and a feather, eye patch, striped shirt and a wooden leg.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - tricorn colour
 */
const pirate: SkinBuilder = (b, jacket, hat) => {
  boots(b, BOOT, true);
  // Peg leg: a wooden stump with a metal ring.
  b.add(cyl(0.05, 0.07, 0.2, 8), '#8A5A32', { pos: [0.11, 0.12, 0.03] });
  b.add(cyl(0.075, 0.075, 0.03, 8), '#C8CED8', { pos: [0.11, 0.04, 0.03] });
  torso(b, jacket);
  for (const y of [0.37, 0.47, 0.57]) b.add(cyl(0.283, 0.283, 0.05, 18), WHITE, { pos: [0, y, 0] });
  // Belt and buckle.
  b.add(cyl(0.288, 0.288, 0.07, 18), '#3A2418', { pos: [0, 0.28, 0] });
  b.add(rbox(0.1, 0.09, 0.03, 0.01), '#FFD23F', { pos: [0, 0.28, 0.29] });
  arms(b, jacket, '#E8C9A0');
  head(b);
  // Hair under the hat, eye patch with its strap, and a gold earring.
  b.add(sphere(0.245, 14, 8), '#5A3A28', { pos: [0, 0.96, -0.04], scale: [1, 0.85, 1] });
  b.add(sphere(0.08, 8, 6), '#15151F', { pos: [0.085, HEAD_Y + 0.03, HEAD_R * 0.86 + 0.06], scale: [1.15, 1.15, 0.5] });
  b.add(ring(0.253, 0.012, 20), '#15151F', { pos: [0, HEAD_Y + 0.07, 0], rot: [0, 0, -0.38] });
  b.add(ring(0.045, 0.01, 10), '#FFD23F', { pos: [-0.25, HEAD_Y - 0.08, 0.02], rot: [0, 0, Math.PI / 2] });
  // Tricorn: low crown and three upturned brim flaps (front and two back).
  b.add(cyl(0.2, 0.23, 0.14, 12), hat, { pos: [0, 1.17, 0] });
  for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
    b.add(flap(0.46, 0.05, 0.3, a === 0 ? -0.45 : -0.4, 0.27), hat, { pos: [0, 1.1, 0], rot: [0, a, 0] });
  }
  b.add(ring(0.235, 0.022, 12), contrastColor(hat), { pos: [0, 1.11, 0] });
  // Skull and crossbones on the front.
  b.add(sphere(0.05, 8, 6), WHITE, { pos: [0, 1.22, 0.215], scale: [1, 1, 0.45] });
  b.add(rbox(0.03, 0.025, 0.02, 0.005), WHITE, { pos: [0, 1.17, 0.225] });
  for (const s of [-1, 1]) b.add(rbox(0.16, 0.022, 0.02, 0.005), WHITE, { pos: [0, 1.15, 0.22], rot: [0, 0, s * 0.5] });
  // A big feather in the hat band.
  b.use('app');
  b.add(sphere(0.06, 8, 6), '#E4553F', { pos: [0.19, 1.37, -0.05], scale: [0.5, 2.1, 0.35], rot: [0, 0, -0.35] });
  b.add(cyl(0.012, 0.012, 0.18, 4), WHITE, { pos: [0.18, 1.31, -0.05], rot: [0, 0, -0.35] });
};

/**
 * Sushi master: a happi coat with an obi, a hachimaki headband with a rising-sun disc and tails,
 * and a big nigiri balanced on top of the head.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - headband and belt colour
 */
const sushi: SkinBuilder = (b, jacket, hat) => {
  boots(b, '#6B4A33');
  torso(b, jacket);
  // Crossed coat lapels, a wide obi belt with a knot.
  for (const s of [-1, 1]) b.add(rbox(0.07, 0.4, 0.03, 0.01), WHITE, { pos: [s * 0.04, 0.55, 0.27], rot: [0, 0, s * 0.45] });
  b.add(cyl(0.29, 0.29, 0.1, 18), hat, { pos: [0, 0.34, 0] });
  b.add(rbox(0.1, 0.1, 0.05, 0.02), mixColor(hat, '#000000', 0.25), { pos: [0.1, 0.34, 0.28] });
  arms(b, jacket);
  head(b);
  b.add(sphere(0.255, 14, 8), BLACK_HAIR, { pos: [0, 0.97, -0.04], scale: [1, 0.85, 1] });
  // Hachimaki: a band round the forehead with a sun disc.
  b.add(ring(0.256, 0.035, 24), hat, { pos: [0, 1.05, 0], rot: [-0.12, 0, 0] });
  b.add(sphere(0.07, 10, 8), WHITE, { pos: [0, 1.06, 0.245], scale: [1, 1, 0.3] });
  b.add(sphere(0.04, 8, 6), '#D62828', { pos: [0, 1.06, 0.262], scale: [1, 1, 0.3] });
  // Nigiri on the head: rice, salmon with fat stripes, and a dab of wasabi.
  b.add(rbox(0.36, 0.14, 0.22, 0.06), WHITE, { pos: [0, 1.23, 0] });
  b.add(rbox(0.4, 0.07, 0.25, 0.035), '#FF7F50', { pos: [0, 1.34, 0] });
  for (const x of [-0.1, 0.02, 0.14]) b.add(rbox(0.025, 0.012, 0.22, 0.004), '#FFD9C8', { pos: [x, 1.38, 0], rot: [0, 0.2, 0] });
  b.add(sphere(0.04, 7, 5), '#7AB648', { pos: [0.17, 1.29, 0.1] });
  // The two headband tails swing behind.
  b.use('app');
  for (const s of [-1, 1]) b.add(rbox(0.06, 0.24, 0.025, 0.008), hat, { pos: [s * 0.06, 0.95, -0.3], rot: [0.35, 0, s * 0.25] });
};

/**
 * Pizzaiolo: a flat cap, handlebar moustache, red apron and a pizza on a peel on his back.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - cap colour
 */
const pizzaiolo: SkinBuilder = (b, jacket, hat) => {
  boots(b);
  torso(b, jacket);
  b.add(rbox(0.42, 0.4, 0.07, 0.035), '#D9443B', { pos: [0, 0.34, 0.24], rot: [0.08, 0, 0] });
  b.add(rbox(0.42, 0.045, 0.075, 0.015), WHITE, { pos: [0, 0.27, 0.242], rot: [0.08, 0, 0] });
  b.add(rbox(0.42, 0.045, 0.075, 0.015), WHITE, { pos: [0, 0.4, 0.238], rot: [0.08, 0, 0] });
  for (const x of [-0.13, 0.13]) b.add(rbox(0.04, 0.14, 0.03, 0.01), '#D9443B', { pos: [x, 0.59, 0.235], rot: [-0.35, 0, 0] });
  // Green neckerchief.
  b.add(rbox(0.3, 0.05, 0.06, 0.02), '#4E9A58', { pos: [0, 0.6, 0.2] });
  arms(b, jacket);
  head(b);
  b.add(sphere(0.245, 14, 8), '#4A3322', { pos: [0, 0.955, -0.04], scale: [1, 0.85, 1] });
  moustache(b, MOUSTACHE, true);
  // Flat cap: a squashed dome with a button and a short peak.
  b.add(dome(0.275, 16), hat, { pos: [0, 1.04, 0.01], scale: [1.05, 0.62, 1.1] });
  b.add(sphere(0.035, 6, 5), mixColor(hat, '#000000', 0.3), { pos: [0, 1.2, 0.01] });
  b.add(flap(0.3, 0.035, 0.2, -0.12, 0.27), mixColor(hat, '#000000', 0.25), { pos: [0, 1.06, 0] });
  // Peel on the back with a pizza tilted toward the camera, and its wooden handle: it sways.
  b.use('app');
  b.add(cyl(0.025, 0.025, 0.8, 6), '#A86F3A', { pos: [0, 0.65, -0.34], rot: [0.25, 0, 0] });
  b.add(cyl(0.3, 0.3, 0.03, 20), '#C99A5B', { pos: [0, 1.04, -0.43], rot: [1.0, 0, 0] });
  b.add(cyl(0.27, 0.27, 0.02, 20), '#F2C94C', { pos: [0, 1.04, -0.43], rot: [1.0, 0, 0] });
  b.add(cyl(0.2, 0.2, 0.01, 20), '#D9443B', { pos: [0, 1.043, -0.428], rot: [1.0, 0, 0], scale: [1, 1, 0.9] });
  for (const [x, y, z] of [[-0.1, 1.1, -0.38], [0.1, 1.0, -0.47], [0.02, 1.15, -0.36], [-0.12, 0.96, -0.45]] as const) {
    b.add(cyl(0.045, 0.045, 0.02, 8), '#B8302A', { pos: [x, y, z], rot: [1.0, 0, 0] });
  }
};

/**
 * Viking: a horned helmet, a huge beard, braids, a fur collar and a thick belt.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - helmet colour
 */
const viking: SkinBuilder = (b, jacket, hat) => {
  boots(b, '#6B4A33');
  torso(b, jacket);
  b.add(ring(0.27, 0.075, 16), '#9A6B3F', { pos: [0, 0.74, 0] });
  b.add(cyl(0.288, 0.288, 0.07, 18), '#4A3020', { pos: [0, 0.3, 0] });
  b.add(rbox(0.1, 0.1, 0.03, 0.01), '#C8CED8', { pos: [0, 0.3, 0.29] });
  arms(b, jacket, '#E8C9A0');
  head(b);
  // Beard in two bulges.
  const beard = '#D9772B';
  b.add(sphere(0.19, 12, 8), beard, { pos: [0, 0.7, 0.1], scale: [1.1, 0.85, 0.85] });
  b.add(sphere(0.12, 10, 7), beard, { pos: [0, 0.6, 0.14], scale: [0.9, 1.2, 0.8] });
  // Horned helmet: iron dome, brow band and two two-part horns curving out and up.
  b.add(dome(0.275, 16), hat, { pos: [0, 1.0, 0], scale: [1, 0.95, 1] });
  b.add(ring(0.268, 0.03, 20), '#C8CED8', { pos: [0, 1.04, 0] });
  const horn = '#F4EAD0';
  for (const s of [-1, 1]) {
    const lean = -s * 1.05;
    b.add(spike(0.05, 0.075, 0.2, lean), horn, { pos: [s * 0.25, 1.08, 0] });
    const ex = s * 0.25 + Math.sin(-lean) * 0.2;
    const ey = 1.08 + Math.cos(lean) * 0.2;
    b.add(spike(0.01, 0.05, 0.2, lean * 0.15), horn, { pos: [ex, ey, 0] });
  }
  // Braids at the sides, tied with beads: they swing.
  b.use('app');
  for (const s of [-1, 1]) {
    b.add(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8), beard, { pos: [s * 0.24, 0.72, 0.07], rot: [0, 0, s * 0.1] });
    b.add(sphere(0.035, 6, 5), '#3B8ED0', { pos: [s * 0.245, 0.58, 0.07] });
  }
};

/**
 * Astronaut: a big white helmet with a visor ring round the face, an antenna and an air pack.
 * @param b - the rig
 * @param jacket - suit (jacket) colour
 * @param hat - visor ring, antenna and pack colour
 */
const astronaut: SkinBuilder = (b, jacket, hat) => {
  boots(b, '#E8ECF2');
  torso(b, jacket);
  // Chest control panel with three lights, and a belt.
  b.add(rbox(0.22, 0.15, 0.04, 0.015), '#E8ECF2', { pos: [0, 0.5, 0.275], rot: [0.08, 0, 0] });
  b.add(sphere(0.026, 6, 5), '#E4553F', { pos: [-0.06, 0.5, 0.3] });
  b.add(sphere(0.026, 6, 5), '#4E9A58', { pos: [0, 0.5, 0.3] });
  b.add(sphere(0.026, 6, 5), hat, { pos: [0.06, 0.5, 0.3] });
  b.add(cyl(0.287, 0.287, 0.05, 18), '#E8ECF2', { pos: [0, 0.3, 0] });
  // Air pack with two tanks.
  b.add(rbox(0.4, 0.46, 0.18, 0.05), '#E8ECF2', { pos: [0, 0.52, -0.33] });
  for (const x of [-0.1, 0.1]) b.add(cyl(0.07, 0.07, 0.4, 10), hat, { pos: [x, 0.52, -0.46] });
  arms(b, jacket, '#E8ECF2');
  head(b);
  // Helmet shell behind and around the head, with a visor ring framing the face.
  b.add(sphere(0.33, 18, 12), '#F4F7FB', { pos: [0, HEAD_Y + 0.03, -0.07], scale: [1, 1, 0.92] });
  b.add(new THREE.TorusGeometry(0.255, 0.05, 8, 24), hat, { pos: [0, HEAD_Y + 0.0, 0.17] });
  b.add(cyl(0.34, 0.34, 0.06, 18), '#C8CED8', { pos: [0, 0.69, -0.02] });
  // Antenna with a bobble.
  b.use('app');
  b.add(cyl(0.012, 0.012, 0.2, 5), '#C8CED8', { pos: [0.18, 1.35, -0.1], rot: [0, 0, -0.3] });
  b.add(sphere(0.055, 8, 6), hat, { pos: [0.22, 1.46, -0.1] });
};

/**
 * Robot: a boxy metal head with screen eyes and a speaker grille, bolts, an antenna with a
 * glowing bulb, claw hands and a riveted chest. Its eyes are two lit squares with a lens each.
 * @param b - the rig
 * @param jacket - body colour
 * @param hat - antenna bulb, ear and lens colour
 */
const robot: SkinBuilder = (b, jacket, hat) => {
  const metal = '#C9D2DE';
  boots(b, '#6C7685');
  torso(b, jacket);
  // Chest hatch with a dial and rivets.
  b.add(rbox(0.28, 0.2, 0.04, 0.02), '#2F3A52', { pos: [0, 0.5, 0.275], rot: [0.08, 0, 0] });
  b.add(cyl(0.05, 0.05, 0.03, 10), hat, { pos: [-0.06, 0.5, 0.3], rot: [Math.PI / 2, 0, 0] });
  for (const x of [0.02, 0.06, 0.1]) b.add(rbox(0.025, 0.1, 0.02, 0.005), metal, { pos: [x, 0.5, 0.3] });
  for (const y of [0.34, 0.2]) b.add(cyl(0.287, 0.287, 0.035, 18), metal, { pos: [0, y, 0] });
  // Arms with pincer claws.
  for (const x of [-0.34, 0.34]) {
    b.add(new THREE.CapsuleGeometry(0.075, 0.18, 4, 8), metal, { pos: [x, 0.46, 0.05], rot: [0.3, 0, x > 0 ? 0.35 : -0.35] });
    b.add(sphere(0.07, 8, 6), '#6C7685', { pos: [x * 1.25, 0.34, 0.1] });
    for (const d of [-1, 1]) b.add(rbox(0.035, 0.035, 0.12, 0.01), metal, { pos: [x * 1.3 + d * 0.04, 0.3, 0.2] });
  }
  // Square head with a dark face plate and a speaker grille.
  b.use('head');
  b.add(rbox(0.52, 0.44, 0.46, 0.09), metal, { pos: [0, HEAD_Y + 0.02, 0] });
  b.add(rbox(0.42, 0.3, 0.04, 0.03), '#2F3A52', { pos: [0, HEAD_Y + 0.02, 0.225] });
  for (const x of [-0.075, -0.025, 0.025, 0.075]) b.add(rbox(0.022, 0.07, 0.03, 0.006), '#E0E6F0', { pos: [x, HEAD_Y - 0.06, 0.25] });
  for (const s of [-1, 1]) b.add(cyl(0.065, 0.065, 0.08, 10), hat, { pos: [s * 0.29, HEAD_Y + 0.02, 0], rot: [0, 0, Math.PI / 2] });
  // Screen eyes: a lit square with a lens that can look around.
  const lens = mixColor(hat, '#000000', hat === '#FFFFFF' ? 0.6 : 0.15);
  for (const x of [-0.1, 0.1]) {
    b.parts.eyes.add(rbox(0.13, 0.13, 0.03, 0.02), WHITE, { pos: [x, HEAD_Y + 0.06, 0.25] });
    b.parts.eyes.add(rbox(0.07, 0.07, 0.03, 0.01), lens, { pos: [x, HEAD_Y + 0.06, 0.27] });
    b.parts.eyes.add(rbox(0.02, 0.02, 0.03, 0.004), WHITE, { pos: [x + 0.015, HEAD_Y + 0.075, 0.285] });
  }
  // Antenna and bulb.
  b.use('app');
  b.add(cyl(0.014, 0.014, 0.2, 5), '#6C7685', { pos: [0, 1.28, 0] });
  b.add(sphere(0.065, 10, 8), hat, { pos: [0, 1.42, 0] });
};

/**
 * Cowboy: a wide curled stetson with a dangling tassel, red bandana, sheriff star, moustache and
 * a big belt buckle.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - hat colour
 */
const cowboy: SkinBuilder = (b, jacket, hat) => {
  const band = contrastColor(hat) === '#FFD23F' ? '#FFD23F' : '#4A2A18';
  boots(b, '#6B4226');
  torso(b, jacket);
  // Leather vest panels, belt with a big buckle, sheriff star.
  for (const s of [-1, 1]) b.add(rbox(0.13, 0.42, 0.05, 0.02), '#8A5A32', { pos: [s * 0.14, 0.5, 0.265], rot: [0.05, 0, s * 0.08] });
  b.add(cyl(0.288, 0.288, 0.07, 18), '#4A2A18', { pos: [0, 0.3, 0] });
  b.add(rbox(0.14, 0.1, 0.03, 0.02), '#FFD23F', { pos: [0, 0.3, 0.29] });
  b.add(cyl(0.065, 0.065, 0.02, 5), '#FFD23F', { pos: [0.15, 0.53, 0.295], rot: [Math.PI / 2, 0.3, 0] });
  // Bandana: a red triangle at the neck with white dots.
  b.add(cyl(0.2, 0.0, 0.2, 3), '#D9443B', { pos: [0, 0.62, 0.17], rot: [0.55, Math.PI, 0], scale: [1, 1, 0.5] });
  b.add(rbox(0.34, 0.06, 0.06, 0.02), '#D9443B', { pos: [0, 0.69, 0.18] });
  for (const x of [-0.06, 0.06]) b.add(sphere(0.014, 5, 4), WHITE, { pos: [x, 0.58, 0.24] });
  arms(b, jacket, '#8A5A32');
  head(b);
  b.add(sphere(0.245, 14, 8), '#8A5A32', { pos: [0, 0.95, -0.04], scale: [1, 0.8, 1] });
  moustache(b, '#6B4226', false);
  // Stetson: wide brim curled up at the sides, tall dented crown, band with a buckle.
  b.add(cyl(0.44, 0.44, 0.035, 22), hat, { pos: [0, 1.1, 0], scale: [1, 1, 0.92] });
  for (const s of [-1, 1]) b.add(rbox(0.26, 0.035, 0.46, 0.015), hat, { pos: [s * 0.5, 1.2, 0], rot: [0, 0, s * -0.55] });
  b.add(cyl(0.17, 0.23, 0.3, 14), hat, { pos: [0, 1.26, 0] });
  b.add(rbox(0.08, 0.05, 0.3, 0.02), mixColor(hat, '#000000', 0.25), { pos: [0, 1.41, 0] });
  b.add(cyl(0.232, 0.238, 0.07, 14), band, { pos: [0, 1.15, 0] });
  b.add(rbox(0.07, 0.06, 0.03, 0.01), '#FFD23F', { pos: [0, 1.15, 0.235] });
  // A cord with a bead dangling off the brim.
  b.use('app');
  b.add(rbox(0.02, 0.2, 0.02, 0.005), '#4A2A18', { pos: [0.38, 1.02, 0.05] });
  b.add(sphere(0.045, 7, 5), '#FFD23F', { pos: [0.38, 0.9, 0.05] });
};

/**
 * Shih Tzu: a gold-and-white dog drawn from real breed proportions. A broad round golden head
 * with a cream blaze down the face and a short flat cream muzzle, a big dark button nose, a
 * little underbite with a pink tongue, shaggy beard and moustache, and big round glossy eyes
 * ringed in dark fur and set wide under a clear gap beneath the fringe. Long dark-chestnut ears
 * droop to the jaw and blend into layered golden tufts; a cream chest ruff, plumed tail and a
 * topknot tied with a bow in the hat colour (the swinging part) finish it. Colours are warm and
 * saturated on purpose (cream, gold, chestnut, near-black) so the face reads on the bright
 * window and glow behind it instead of washing out to white. Eyes are the standard eyes part,
 * so look-around and blink keep working.
 * @param b - the rig
 * @param jacket - jacket colour
 * @param hat - bow colour
 */
const shihtzu: SkinBuilder = (b, jacket, hat) => {
  const cream = '#E6C892';
  const creamLight = '#F1DCB0';
  const gold = '#B06A24';
  const goldLight = '#D4913F';
  const chestnut = '#3D1C0C';
  const dark = '#1B0D07';
  const r = HEAD_R;
  boots(b, '#E8CFA0');
  torso(b, jacket);
  // Cream chest ruff under the chin, with a few side tufts so the outline is fluffy, not smooth.
  b.add(sphere(0.14, 7, 5), cream, { pos: [0, 0.62, 0.2], scale: [1.5, 1, 0.85] });
  for (const s of [-1, 1]) {
    b.add(sphere(0.085, 7, 5), creamLight, { pos: [s * 0.16, 0.58, 0.2], scale: [0.9, 1.2, 0.8], rot: [0, 0, s * 0.3] });
    b.add(sphere(0.09, 7, 5), gold, { pos: [s * 0.25, 0.7, -0.02], scale: [0.8, 1, 1.1] });
  }
  // Plumed tail arching up behind the back in layers, golden with a pale tip (it peeks past the
  // jacket from the front, which is what tells a dog from a cook in a costume).
  const tail: Array<[number, number, number, number, string]> = [
    [0.04, 0.4, -0.3, 0.1, gold],
    [0.08, 0.56, -0.38, 0.115, goldLight],
    [0.13, 0.74, -0.36, 0.115, gold],
    [0.14, 0.9, -0.28, 0.1, cream],
  ];
  for (const [x, y, z, rad, col] of tail) b.add(sphere(rad, 7, 5), col, { pos: [x, y, z], scale: [0.9, 1.1, 0.9] });
  arms(b, jacket, '#EBD3A4');

  // Head: broad, round and a touch wide; golden all over, with cream laid on the face.
  b.use('head');
  b.add(sphere(r, 16, 12), gold, { pos: [0, HEAD_Y, 0], scale: [1.06, 0.97, 1] });
  // Cream blaze from the topknot down between the eyes, widening into the flat muzzle.
  b.add(sphere(0.1, 7, 5), cream, { pos: [0, HEAD_Y + 0.06, 0.2], scale: [0.5, 1.55, 0.5] });
  b.add(sphere(0.12, 10, 8), cream, { pos: [0, HEAD_Y - 0.06, 0.19], scale: [1.25, 0.85, 0.85] });
  // Dark fur rings round the eyes, then the nose, mouth, little underbite and tongue.
  for (const s of [-1, 1]) b.add(sphere(0.095, 7, 5), dark, { pos: [s * 0.108, HEAD_Y + 0.03, 0.2], scale: [1.05, 1.1, 0.45] });
  b.add(sphere(0.05, 7, 5), '#15100E', { pos: [0, HEAD_Y - 0.04, 0.283], scale: [1.3, 0.95, 0.8] });
  b.add(sphere(0.013, 5, 4), '#8A7A74', { pos: [-0.015, HEAD_Y - 0.025, 0.322], scale: [1.4, 0.8, 0.5] });
  b.add(rbox(0.085, 0.016, 0.02, 0.006), dark, { pos: [0, HEAD_Y - 0.105, 0.29] });
  b.add(sphere(0.026, 7, 5), cream, { pos: [0, HEAD_Y - 0.13, 0.275], scale: [1.4, 0.8, 0.8] });
  b.add(sphere(0.03, 7, 5), '#FF6F86', { pos: [0.018, HEAD_Y - 0.15, 0.285], scale: [0.9, 1.25, 0.5] });
  // Moustache either side of the nose and a shaggy beard falling over the chest.
  for (const s of [-1, 1]) {
    b.add(sphere(0.07, 7, 5), creamLight, { pos: [s * 0.095, HEAD_Y - 0.1, 0.225], scale: [1.5, 0.85, 0.9], rot: [0, 0, s * -0.25] });
  }
  b.add(sphere(0.15, 7, 5), creamLight, { pos: [0, HEAD_Y - 0.18, 0.13], scale: [1.15, 0.95, 0.85] });
  b.add(sphere(0.07, 7, 5), cream, { pos: [0, HEAD_Y - 0.25, 0.14], scale: [1, 1.1, 0.8] });
  // Small cream brow spots above the eyes give the face its expression.
  for (const s of [-1, 1]) b.add(sphere(0.03, 6, 5), creamLight, { pos: [s * 0.1, HEAD_Y + 0.115, 0.215], scale: [1.2, 0.7, 0.6] });
  // Layered fringe over the brow, well above the eyes: gold at the sides, cream near the blaze.
  for (let i = -2; i <= 2; i++) {
    const yaw = i * 0.4;
    const pitch = 0.9 - Math.abs(i) * 0.1;
    const rad = r * 1.0;
    const col = Math.abs(i) <= 1 ? goldLight : gold;
    b.add(sphere(0.075, 7, 5), col, {
      pos: [Math.sin(yaw) * Math.cos(pitch) * rad, HEAD_Y + Math.sin(pitch) * rad, Math.cos(yaw) * Math.cos(pitch) * rad],
      scale: [0.9, 1.3, 0.7],
      rot: [0.3, -yaw, -yaw * 0.5],
    });
  }
  // Long drooping ears: chestnut, flared a little, with a golden cap where they meet the head
  // and a lighter feathered tip, so they read as one flowing coat rather than glued-on flaps.
  for (const s of [-1, 1]) {
    b.add(sphere(0.13, 7, 5), chestnut, { pos: [s * 0.28, HEAD_Y - 0.13, -0.01], scale: [0.45, 1.8, 0.95], rot: [0, 0, s * 0.14] });
    b.add(sphere(0.09, 7, 5), gold, { pos: [s * 0.255, HEAD_Y + 0.06, -0.01], scale: [0.55, 1.0, 1.0] });
    b.add(sphere(0.07, 7, 5), goldLight, { pos: [s * 0.32, HEAD_Y - 0.36, 0.0], scale: [0.5, 1.2, 0.8], rot: [0, 0, s * 0.2] });
    b.add(sphere(0.06, 7, 5), cream, { pos: [s * 0.23, HEAD_Y - 0.12, 0.12], scale: [0.7, 1.2, 0.7] });
  }
  // Eyes: big, round, dark and glossy with two glints, wide set, no whites (see Sink eyes part).
  for (const x of [-0.108, 0.108]) {
    b.parts.eyes.add(sphere(0.074, 10, 8), '#0B0605', { pos: [x, HEAD_Y + 0.03, r * 0.86], scale: [1, 1.06, 0.6] });
    b.parts.eyes.add(sphere(0.021, 6, 5), '#FFFFFF', { pos: [x + 0.022, HEAD_Y + 0.052, r * 0.86 + 0.038] });
    b.parts.eyes.add(sphere(0.01, 5, 4), '#FFFFFF', { pos: [x - 0.02, HEAD_Y + 0.008, r * 0.86 + 0.04] });
  }
  // The topknot with its bow, swinging on its own: a fountain of cream-gold fur, then the bow.
  b.use('app');
  const knot = mixColor(hat, '#000000', 0.3);
  b.add(sphere(0.075, 7, 5), goldLight, { pos: [0, 1.21, 0.04], scale: [1, 1.1, 1] });
  for (const [x, y, rz] of [[-0.05, 1.38, 0.5], [0.05, 1.38, -0.5], [0, 1.4, 0]] as const) {
    b.add(sphere(0.045, 7, 5), creamLight, { pos: [x, y, 0.04], scale: [0.7, 1.6, 0.8], rot: [0, 0, rz] });
  }
  for (const s of [-1, 1]) b.add(sphere(0.085, 7, 5), hat, { pos: [s * 0.1, 1.285, 0.05], scale: [1.25, 0.9, 0.5], rot: [0, 0, s * 0.4] });
  b.add(sphere(0.048, 7, 5), knot, { pos: [0, 1.285, 0.06] });
};

const BUILDERS: Record<ChefSkinId, SkinBuilder> = { classic, mexican, pirate, sushi, pizzaiolo, viking, astronaut, robot, cowboy, shihtzu };

/** The four finished parts of a chef, each a vertex-coloured geometry. */
export type RigGeometry = Record<PartName, THREE.BufferGeometry>;

/**
 * Build the parts of a skin in chef space.
 * @param skin - skin id
 * @param hat - hat colour id
 * @param jacket - seat colour as a CSS colour
 * @returns the four parts, shaded
 */
function buildParts(skin: ChefSkinId, hat: HatColorId, jacket: string): RigGeometry {
  const b = new RigBuilder();
  // Falls back to the classic chef if an id from an older or newer client is unknown here.
  (BUILDERS[skin] ?? BUILDERS[CHEF_SKINS.classic.id])(b, jacket, hatHex(hat));
  const out = {} as RigGeometry;
  for (const name of ['body', 'head', 'eyes', 'app'] as const) out[name] = shade(b.parts[name].build(), BODY_AO);
  return out;
}

const mergedCache = new Map<string, THREE.BufferGeometry>();
/** A chef rig ready to draw: the appendage is null when it was merged into the head. */
export type RigParts = Omit<RigGeometry, 'app'> & { app: THREE.BufferGeometry | null };

const rigCache = new Map<string, RigParts>();

/**
 * A chef in a given skin as ONE cached geometry, for places that do not animate it (the
 * neighbours in the carousel).
 * @param skin - skin id from the shared skin table
 * @param hat - hat colour id from the shared palette
 * @param jacket - seat colour for jacket and sleeves, as a CSS colour
 * @returns cached geometry, feet at y = 0, facing +z
 */
export function skinGeometry(skin: ChefSkinId, hat: HatColorId, jacket: string): THREE.BufferGeometry {
  const key = `${skin}|${hat}|${jacket}`;
  let g = mergedCache.get(key);
  if (!g) {
    const parts = buildParts(skin, hat, jacket);
    const list = [parts.body, parts.head, parts.eyes, parts.app].filter((p) => p.attributes.position);
    g = mergeGeometries(list, false);
    for (const p of list) p.dispose();
    mergedCache.set(key, g);
  }
  return g;
}

/**
 * A chef split into parts that move on their own. The head and appendage are shifted so their
 * origin is their pivot (the neck, the hanging point), and the eyes so theirs is the eye line
 * (so they blink in place). The mesh positions in `ChefRig` undo the shifts.
 * @param skin - skin id
 * @param hat - hat colour id
 * @param jacket - seat colour as a CSS colour
 * @param lite - low-end devices: the appendage stays part of the head (one mesh less to draw)
 * @returns cached parts; `app` is null when merged into the head
 */
export function chefRig(skin: ChefSkinId, hat: HatColorId, jacket: string, lite: boolean): RigParts {
  const key = `${skin}|${hat}|${jacket}|${lite ? 1 : 0}`;
  let r = rigCache.get(key);
  if (!r) {
    const parts = buildParts(skin, hat, jacket);
    const pivot = APP_PIVOT[skin] ?? APP_PIVOT.classic;
    let headGeo = parts.head;
    let app: THREE.BufferGeometry | null = parts.app;
    if (lite) {
      headGeo = mergeGeometries([parts.head, parts.app], false);
      parts.head.dispose();
      parts.app.dispose();
      app = null;
    } else {
      app.translate(-pivot[0], -pivot[1], -pivot[2]);
    }
    headGeo.translate(0, -NECK_Y, 0);
    parts.eyes.translate(0, -EYE_Y, 0);
    r = { body: parts.body, head: headGeo, eyes: parts.eyes, app };
    rigCache.set(key, r);
  }
  return r;
}

