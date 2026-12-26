import { getRecipe } from '@loco/shared';
import type { Ticket } from '@loco/shared';
import { Icon, IconButton, IngredientIcon, Pill } from '../../components';
import { useHud } from './hudStore';

/** Fraction of patience left under which a ticket counts as urgent. Presentation threshold only. */
const URGENT_FRAC = 0.25;

/**
 * Seconds as m:ss.
 * @param sec - whole seconds
 * @returns formatted clock
 */
function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/**
 * One order card: a paper ticket with an icon strip of the recipe and a patience bar.
 * Status is never colour alone:
 *  - patience is a bar LENGTH that shrinks, split into notches so progress reads by count;
 *  - urgent tickets swing on their clip, swap the bar for a hazard-striped one and show an alert
 *    triangle (shape change);
 *  - the oldest ticket (serving it keeps the streak) is larger, has a thick yellow frame and a
 *    pennant tab pinned on top.
 * @param props.ticket - the order
 * @param props.oldest - whether it is the oldest open order
 */
function TicketCard({ ticket, oldest }: { ticket: Ticket; oldest: boolean }) {
  const recipe = getRecipe(ticket.recipeId);
  const frac = Math.max(0, Math.min(1, ticket.remainingTicks / ticket.patienceTicks));
  const urgent = frac < URGENT_FRAC;
  const low = frac < 0.5;
  const iconSize = recipe.items.length > 3 ? 'size-6' : recipe.items.length > 2 ? 'size-7' : 'size-8';
  const fill = urgent ? 'var(--color-alert)' : low ? 'var(--color-warn)' : 'var(--color-good)';
  return (
    // Outer wrapper owns the drop-in, inner one owns the urgent swing: two animations on one
    // element would fight over `transform`.
    <li className="animate-ticket-in" aria-label={`${recipe.name}${urgent ? ', hurry' : ''}${oldest ? ', oldest' : ''}`}>
      <div className={`relative origin-top ${urgent ? 'animate-wobble' : ''} ${oldest ? 'scale-[1.08]' : ''}`}>
        {oldest && (
          // Pennant pinned to the top edge: a shape cue for "serve this one first".
          <svg viewBox="0 0 28 18" className="absolute -top-3.5 left-1/2 z-10 h-4 w-7 -translate-x-1/2" aria-hidden>
            <path d="M2 2h24L14 16Z" fill="var(--color-primary)" stroke="var(--color-ink)" strokeWidth="3" strokeLinejoin="round" />
          </svg>
        )}
        <div
          className={`rounded-chip border-[3px] bg-paper px-2 pb-1.5 pt-1.5 text-ink shadow-[0_4px_0_0_var(--color-ink)] ${oldest ? 'border-ink ring-[3px] ring-primary' : 'border-ink'}`}
        >
          <div className="flex min-w-[72px] items-center justify-center gap-0.5">
            {recipe.items.map((id, i) => (
              <IngredientIcon key={i} id={id} className={iconSize} />
            ))}
          </div>
          <div className="mt-1.5 flex items-center gap-1">
            {/* The bar: its width is the patience left. Urgent swaps to a hazard stripe. */}
            <div className="relative h-3 flex-1 overflow-hidden rounded-full border-2 border-ink bg-paper-shade">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${frac * 100}%`,
                  background: urgent
                    ? 'repeating-linear-gradient(135deg, var(--color-alert) 0 5px, var(--color-ink) 5px 9px)'
                    : fill,
                }}
              />
              {/* Notches at thirds so the remaining length can be counted, not just judged. */}
              <span className="absolute inset-y-0 left-1/3 w-0.5 bg-ink/50" />
              <span className="absolute inset-y-0 left-2/3 w-0.5 bg-ink/50" />
            </div>
            {urgent && <Icon name="alert" className="size-4 shrink-0 text-alert-edge" />}
          </div>
        </div>
      </div>
    </li>
  );
}

/**
 * Render a score pop-up's text, swapping the emoji the game sends for kit icons.
 * @param text - raw pop text such as "+120 x3 ✨" or the sad-face emoji
 * @returns icon-aware content
 */
function PopText({ text }: { text: string }) {
  if (text.includes('😞')) return <Icon name="sad" className="size-14" />;
  const sparkle = text.includes('✨');
  const label = text.replace('✨', '').trim();
  return (
    <>
      {label}
      {sparkle && <Icon name="sparkle" className="ml-1 inline size-8 align-[-0.1em] text-paper" />}
    </>
  );
}

/**
 * Heads-up display over the 3D kitchen: ticket rail on top, score and combo bottom-left, timer and
 * Pause bottom-right (thumb zone), pop-ups and the countdown in the middle. Every
 * element sits on a solid outlined plate or ink-stroked type so it stays legible over any scene.
 * The layer ignores pointer events, except the pause button, so taps reach the kitchen.
 * @param props.onPause - opens the pause menu
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const { tickets, score, streak, remainingSec, rush, countdown, pops } = useHud();
  const multiplier = Math.min(4, 1 + streak);
  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center px-3"
      style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <ul className="flex min-h-[78px] items-start justify-center gap-2.5 pt-3" aria-label="Orders">
        {tickets.map((t, i) => (
          <TicketCard key={t.id} ticket={t} oldest={i === 0} />
        ))}
      </ul>

      <div className="relative w-full flex-1">
        {pops.map((p) => (
          <div
            key={p.id}
            className="pop-float ink-stroke absolute left-1/2 top-1/3 whitespace-nowrap text-[2.5rem] leading-none text-primary"
          >
            <PopText text={p.text} />
          </div>
        ))}
        {countdown > 0 && (
          <div key={countdown} className="absolute inset-0 grid animate-count place-items-center">
            <span className="ink-stroke text-giant text-primary" role="status" aria-label={`${countdown}`}>
              {countdown}
            </span>
          </div>
        )}
      </div>

      {/* Bottom corners, like the tickets' compact top rail: score and combo bottom-left, timer
          above Pause bottom-right. Keeps the middle of the screen (the kitchen) clear, and Pause
          stays under the thumb. */}
      <div className="flex w-full items-end justify-between">
        <div className="flex flex-col items-start gap-2.5">
          {/* Keyed by the multiplier so every change remounts the number and replays the bump. */}
          <Pill tone={multiplier > 1 ? 'primary' : 'night'} label={`Combo times ${multiplier}`}>
            <Icon name="flame" className={`size-6 ${multiplier > 1 ? 'text-accent-edge' : 'text-paper/60'}`} />
            <span key={multiplier} className={multiplier > 1 ? 'inline-block animate-bump' : 'inline-block'}>x{multiplier}</span>
          </Pill>
          <Pill label={`Score ${score}`}>
            <Icon name="star" className="size-6 text-primary" />
            <span className="min-w-[2ch] text-center">{score}</span>
          </Pill>
        </div>
        <div className="flex flex-col items-end gap-3">
          {/* Rush changes the plate's colour AND its shape: bolt icon in place of the clock, and a throb. */}
          <Pill tone={rush ? 'alert' : 'night'} label={rush ? `Rush, ${clock(remainingSec)} left` : `${clock(remainingSec)} left`} className={rush ? 'animate-throb' : ''}>
            <Icon name={rush ? 'bolt' : 'clock'} className="size-6" />
            <span>{clock(remainingSec)}</span>
          </Pill>
          <IconButton icon="pause" aria-label="Pause" diameter={64} onClick={onPause} className="pointer-events-auto" />
        </div>
      </div>
    </div>
  );
}
