import { DEFAULT_LOOK, POSTCARD_MAX_CHEFS } from '@loco/shared';
import type { PostcardChef, SeatLook } from '@loco/shared';
import { SEAT_JACKET } from '../../rendering/jackets';

/** Seat colours in seat order, for a chef whose look the host did not report. */
const SEAT_ORDER = ['red', 'blue', 'green', 'yellow'] as const;

/**
 * The chefs a postcard shows, with the skins and hat colours of the run. Missing looks (an older
 * server) fall back to the default chef in that seat's colour. Never reads a nickname: the
 * picture carries no personal data.
 * @param looks - what each seat looked like in the run, if known
 * @param count - how many chefs were in the run (used when `looks` is short or missing)
 * @returns one chef per seat, at least one and at most POSTCARD_MAX_CHEFS
 */
export function chefsFromLooks(looks: readonly SeatLook[] | undefined, count: number): PostcardChef[] {
  const n = Math.max(1, Math.min(POSTCARD_MAX_CHEFS, looks && looks.length > 0 ? looks.length : count));
  return Array.from({ length: n }, (_, i) => {
    const look = looks?.[i];
    const color = look?.color ?? SEAT_ORDER[i % SEAT_ORDER.length]!;
    return { jacket: SEAT_JACKET[color], skin: look?.skin ?? DEFAULT_LOOK.skin, hat: look?.hat ?? DEFAULT_LOOK.hat };
  });
}
