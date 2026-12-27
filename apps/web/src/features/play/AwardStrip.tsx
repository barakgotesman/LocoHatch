import { Suspense, lazy, useRef } from 'react';
import { AWARDS, CHEF_COLORS, DEFAULT_LOOK } from '@loco/shared';
import type { AwardDef, AwardResult, SeatLook } from '@loco/shared';
import { Icon, useMotion } from '../../components';
import { CHEF_LOOK } from '../party/partyParts';
import { AwardGlyph } from './awardIcons';

// The 3D chefs share the lobby's one-canvas lineup; it is its own chunk, so the results screen
// shows its cards first and the models stand up a moment later.
const ChefRow = lazy(async () => ({ default: (await import('../skins/SkinStage')).SeatLineup }));

/** Presentation timing only: wait for the stars and badges, then pop the cards one by one. */
const CARD_STEP_S = 0.14;

/**
 * Seats to draw: the game's real looks, or default chefs for an older server that sent none.
 * @param looks - seat looks from the host, if known
 * @param awards - awards, used only to size the fallback crew
 * @returns one look per seat
 */
function seatsOf(looks: readonly SeatLook[] | undefined, awards: readonly AwardResult[]): SeatLook[] {
  if (looks && looks.length > 0) return [...looks];
  const n = awards.reduce((m, a) => Math.max(m, a.seat + 1), 1);
  return Array.from({ length: n }, (_, i) => ({ color: CHEF_COLORS[i % CHEF_COLORS.length] ?? 'red', ...DEFAULT_LOOK }));
}

/**
 * The winners' podium under the score: every chef of the party standing in their own column as a
 * 3D model (their skin, hat and jacket colour), and under each chef the award cards they won. A
 * card shows the award icon and a short caption; the column also carries the chef's shape badge,
 * so ownership never rests on colour alone. The server decides who won; this only draws what the
 * results data says. Renders nothing when there are no awards. Cards are not buttons, so they
 * need no touch target.
 * @param props.awards - awards from the level-end data
 * @param props.looks - how each seat looks in game, by seat index
 * @param props.delayS - seconds to wait before the first card pops in
 */
export function AwardStrip({ awards, looks, delayS }: { awards: readonly AwardResult[]; looks: readonly SeatLook[] | undefined; delayS: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from('[data-chef]', { y: 26, opacity: 0, duration: 0.45, ease: 'back.out(1.8)', stagger: 0.08, delay: delayS - 0.2 });
    gsap.from('[data-award]', { scale: 0.2, rotation: -8, opacity: 0, duration: 0.5, ease: 'back.out(2.2)', stagger: CARD_STEP_S, delay: delayS });
  });
  // An id this build does not know (a newer server) is skipped rather than drawn blank.
  const known = awards.filter((a) => AWARDS.some((d) => d.id === a.id));
  if (known.length === 0) return null;
  const seats = seatsOf(looks, known);
  return (
    <div ref={ref} className="mt-3 w-full px-4 md:col-start-2 md:row-span-3 md:row-start-2 md:self-center" role="group" aria-label="Awards">
      {/* One canvas behind all columns; gap-2 here matches the lineup's column gap. */}
      <div className="pointer-events-none relative h-[7.5rem]" aria-hidden>
        <Suspense fallback={null}>
          <ChefRow looks={seats} />
        </Suspense>
      </div>
      <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${seats.length}, minmax(0, 1fr))` }}>
        {seats.map((seat, i) => {
          const chef = CHEF_LOOK[seat.color];
          const mine = known.flatMap((a) => (a.seat === i ? [AWARDS.find((d) => d.id === a.id)] : [])).filter((d): d is AwardDef => d !== undefined);
          return (
            <li key={i} data-chef aria-label={`${chef.name} chef`} className="flex flex-col items-center gap-2">
              <span className="grid size-8 place-items-center rounded-full text-navy-deep ring-2 ring-white" style={{ background: chef.face }}>
                <Icon name={chef.icon} className="size-5" />
              </span>
              {mine.map((def) => (
                <div
                  key={def.id}
                  data-award
                  aria-label={def.name}
                  className="flex w-full flex-col items-center gap-1 rounded-2xl bg-white/70 px-1 pb-2 pt-2 text-navy shadow-[0_3px_0_rgb(0_0_0/0.12)]"
                >
                  <AwardGlyph icon={def.icon} className="size-9" />
                  <span className="text-center text-[0.7rem] font-bold leading-tight">{def.name}</span>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
