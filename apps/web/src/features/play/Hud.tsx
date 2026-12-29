import { useCallback, useEffect, useRef, useState } from 'react';
import { getIngredient, getRecipe } from '@loco/shared';
import type { Ticket, TicketModifier } from '@loco/shared';
import { Icon, IconButton, IngredientIcon, motion, Pill, useMotion } from '../../components';
import { DishGlyph } from './DishGlyph';
import { useHud } from '../../rendering/hudStore';
import type { Pop } from '../../rendering/hudStore';
import { powerFeedback } from '../../services/feedback';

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
 * Plain-words name of a ticket twist, for the screen reader.
 * @param m - the twist
 * @returns for example "extra cheese"
 */
function modifierLabel(m: TicketModifier): string {
  if (m.kind === 'special') return 'special';
  const what = getIngredient(m.ingredient).name.toLowerCase();
  return m.kind === 'extra' ? `extra ${what}` : m.kind === 'remove' ? `no ${what}` : `${what} well done`;
}

/**
 * Small badge on a slip for its twist. The shape carries the meaning, never colour: extra is a plus
 * beside the ingredient, remove is the ingredient crossed out, well-done is a flame beside it and a
 * special is a sparkle.
 * @param props.modifier - the twist
 */
function ModifierBadge({ modifier }: { modifier: TicketModifier }) {
  return (
    <span className="absolute -right-1 -top-1 flex h-5 items-center gap-px rounded-full bg-navy px-1 text-stucco" data-modifier={modifier.kind}>
      {modifier.kind === 'special' ? (
        <Icon name="sparkle" className="size-4" />
      ) : (
        <>
          {modifier.kind === 'extra' && <Icon name="plus" className="size-3" />}
          {modifier.kind === 'wellDone' && <Icon name="flame" className="size-3.5" />}
          <span className="relative inline-flex">
            <IngredientIcon id={modifier.ingredient} className="size-4" />
            {modifier.kind === 'remove' && <span className="absolute left-1/2 top-1/2 h-0.5 w-5 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded bg-coral" aria-hidden />}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * One order: a slip hanging from the pass, with a coloured head band, one picture of the finished
 * dish and a patience bar. Status is never colour alone:
 *  - patience is a bar LENGTH that shrinks, notched at thirds so it can be counted;
 *  - urgent slips swing, swap the bar for a hazard-striped one and show an alert mark;
 *  - the oldest slip (serving it keeps the streak) is larger and carries a crown on its band.
 * @param props.ticket - the order
 * @param props.oldest - whether it is the oldest open order
 * @param props.leaving - the order is gone from the game and this is only its exit animation
 * @param props.onGone - the exit animation finished
 * @param props.onSelect - the slip was tapped: show its info card
 */
function TicketCard({ ticket, oldest, leaving, onGone, onSelect }: { ticket: Ticket; oldest: boolean; leaving: boolean; onGone: (id: number) => void; onSelect: (id: number) => void }) {
  const recipe = getRecipe(ticket.recipeId);
  const frac = Math.max(0, Math.min(1, ticket.remainingTicks / ticket.patienceTicks));
  const urgent = frac < URGENT_FRAC && !leaving;
  const low = frac < 0.5;
  const fill = low ? 'var(--color-gold)' : 'var(--color-palm)';
  const name = ticket.combo
    ? `Combo: ${ticket.combo.recipes.map((id, i) => `${getRecipe(id).name}${ticket.combo!.done[i] ? ' served' : ''}`).join(', ')}`
    : recipe.name;
  const twist = ticket.modifier ? `, ${modifierLabel(ticket.modifier)}` : '';
  const outer = useRef<HTMLLIElement>(null);
  const slip = useRef<HTMLDivElement>(null);

  useMotion(outer, (gsap) => {
    gsap.from(outer.current, { y: -90, rotation: -10, transformOrigin: '50% 0', duration: 0.55, ease: 'back.out(1.5)' });
  });

  useMotion(
    slip,
    (gsap) => {
      if (!urgent) return;
      gsap.fromTo(slip.current, { rotation: -3.5 }, { rotation: 3.5, transformOrigin: '50% 0', duration: 0.22, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    [urgent],
    { late: true },
  );

  // Served slips are whisked up through the hatch; lost ones shake and drop off the rail.
  useMotion(
    outer,
    (gsap) => {
      if (!leaving) return;
      const lost = useHud.getState().pops.some((p) => p.kind === 'lost' && p.ticketId === ticket.id);
      const done = { onComplete: () => onGone(ticket.id) };
      if (lost) {
        gsap
          .timeline(done)
          .to(outer.current, { x: 6, duration: 0.05, yoyo: true, repeat: 5 })
          .to(outer.current, { y: 130, rotation: 24, opacity: 0, duration: 0.45, ease: 'power2.in' });
      } else {
        gsap
          .timeline(done)
          .fromTo('[data-stamp]', { opacity: 0, scale: 2.4 }, { opacity: 1, scale: 1, duration: 0.18, ease: 'power3.in' })
          .to(outer.current, { y: -130, rotation: 8, opacity: 0, duration: 0.35, ease: 'back.in(1.6)' }, '+=0.12');
      }
    },
    [leaving],
  );

  return (
    <li
      ref={outer}
      // On a wide or landscape screen the slips shrink: there is plenty of room, so a phone-sized slip looks oversized.
      className="pointer-events-auto min-w-0 max-w-[84px] flex-1 origin-top landscape:max-w-[84px] landscape:scale-[0.68]"
      aria-hidden={leaving || undefined}
    >
      <div
        ref={slip}
        role={leaving ? undefined : 'button'}
        tabIndex={leaving ? undefined : 0}
        aria-label={leaving ? undefined : `${name}${twist}${urgent ? ', hurry' : ''}${oldest ? ', oldest' : ''}. Show details`}
        onClick={() => !leaving && onSelect(ticket.id)}
        onKeyDown={(e) => {
          if (!leaving && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelect(ticket.id);
          }
        }}
        className={`relative origin-top cursor-pointer ${oldest ? 'scale-[1.08]' : ''}`}
      >
        <div className="overflow-hidden rounded-[6px] rounded-br-[22px] bg-stucco text-navy shadow-[0_10px_16px_-8px_rgb(17_26_51/0.75)]">
          {/* Head band: coral with a crown for the order to serve first. */}
          <div className={`flex h-4 items-center justify-center ${oldest ? 'bg-coral text-navy-deep' : 'bg-navy text-stucco'}`}>
            {oldest ? <Icon name="crown" className="size-4" /> : <span className="size-1.5 rounded-full bg-stucco" />}
          </div>
          <div className="px-1 pb-2 pt-1">
            {ticket.combo ? (
              // Combo: one small plate per dish, stacked. A served part is dimmed, struck through and
              // ticked, so it reads without colour.
              <div className="flex flex-col items-center gap-0.5">
                {ticket.combo.recipes.map((id, i) => {
                  const done = ticket.combo!.done[i] === true;
                  const part = getRecipe(id);
                  return (
                    <div key={i} data-combo-part={done ? 'done' : 'open'} className={`relative ${done ? 'opacity-40' : ''}`}>
                      <DishGlyph items={part.ordered ? (part.order ?? part.items) : part.items} ordered={part.ordered} size="sm" />
                      {done && (
                        <>
                          <span className="absolute inset-x-0 top-1/2 h-0.5 bg-navy" aria-hidden />
                          <Icon name="check" className="absolute -right-1 -top-1 size-4 rounded-full bg-palm text-stucco" />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              // One picture of the finished dish; an ordered dish is drawn as a stack, bottom first.
              <div className="relative flex justify-center" data-ordered={recipe.ordered ? '' : undefined}>
                <DishGlyph items={recipe.ordered ? (recipe.order ?? recipe.items) : recipe.items} ordered={recipe.ordered} />
                {ticket.modifier && <ModifierBadge modifier={ticket.modifier} />}
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-1">
              <div className="relative h-2.5 flex-1 overflow-hidden bg-stucco-shade">
                <div
                  className="h-full"
                  style={{
                    width: `${frac * 100}%`,
                    background: urgent ? 'repeating-linear-gradient(135deg, var(--color-red) 0 4px, var(--color-navy) 4px 7px)' : fill,
                  }}
                />
                <span className="absolute inset-y-0 left-1/3 w-0.5 bg-stucco" />
                <span className="absolute inset-y-0 left-2/3 w-0.5 bg-stucco" />
              </div>
              {urgent && <Icon name="alert" className="size-4 shrink-0 text-red" />}
            </div>
          </div>
        </div>
        {leaving && (
          <span data-stamp className="absolute inset-0 grid place-items-center opacity-0" aria-hidden>
            <span className="grid size-11 place-items-center rounded-full bg-palm text-stucco">
              <Icon name="check" className="size-7" />
            </span>
          </span>
        )}
      </div>
    </li>
  );
}

/** How long the "orders incoming" cue stays on screen. Presentation only. */
const WAVE_CUE_MS = 3000;

/**
 * Cue shown above the rail just before a burst of orders: three stacked chevrons pointing down at
 * the rail that bounce in turn. The shape and the motion carry the meaning (not colour), and under
 * reduced motion the global rule freezes the bounce but the chevrons still show.
 */
function WaveCue() {
  const pulse = useHud((s) => s.wavePulse);
  const [shownFor, setShownFor] = useState(0);
  useEffect(() => {
    if (pulse === 0) return;
    setShownFor(pulse);
    const t = setTimeout(() => setShownFor(0), WAVE_CUE_MS);
    return () => clearTimeout(t);
  }, [pulse]);
  if (shownFor === 0) return null;
  return (
    <div key={shownFor} className="wave-cue pointer-events-none absolute inset-x-0 top-full flex justify-center" aria-hidden="true">
      <svg width="44" height="40" viewBox="0 0 44 40" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="text-amber-300 drop-shadow">
        <path className="wave-chevron" d="M8 4 L22 14 L36 4" />
        <path className="wave-chevron" style={{ animationDelay: '120ms' }} d="M8 15 L22 25 L36 15" />
        <path className="wave-chevron" style={{ animationDelay: '240ms' }} d="M8 26 L22 36 L36 26" />
      </svg>
    </div>
  );
}

/** Rotation that turns the right-pointing chevron towards each turn direction. */
const LEAN_ROTATION = { right: 0, down: 90, left: 180, up: 270 } as const;

/**
 * Cue for a coming truck turn: a truck with a chevron pointing the way things will slide. The
 * shape and direction carry the meaning (not colour); the truck rocks while it shows, and under
 * reduced motion the global rule freezes the rock but the icon still shows.
 */
function TruckCue() {
  const dir = useHud((s) => s.truckLean);
  if (!dir) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-full flex justify-center" role="status" aria-label={`The truck is turning ${dir}`}>
      <div className="flex h-11 items-center gap-1 rounded-full bg-navy px-3 text-stucco">
        <Icon name="truck" className="truck-rock size-7" />
        <span className="inline-flex text-gold" style={{ transform: `rotate(${LEAN_ROTATION[dir]}deg)` }}>
          <Icon name="chevron" className="size-6" />
        </span>
      </div>
    </div>
  );
}

/**
 * What the info card shows for one recipe: its picture, its name and every ingredient with its
 * name, numbered bottom to top when the build order matters.
 * @param props.recipeId - the dish
 * @param props.served - the part of a combo is already served
 */
function RecipeInfo({ recipeId, served = false }: { recipeId: string; served?: boolean }) {
  const recipe = getRecipe(recipeId);
  const ids = recipe.ordered ? (recipe.order ?? recipe.items) : recipe.items;
  return (
    <div className={`flex items-center gap-3 ${served ? 'opacity-50' : ''}`}>
      <DishGlyph items={ids} ordered={recipe.ordered} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-base leading-tight">
          {recipe.name}
          {served && <Icon name="check" className="ml-1 inline size-4 align-text-bottom text-palm" />}
        </p>
        <ul className="mt-1 flex flex-wrap gap-1">
          {ids.map((id, i) => (
            <li key={i} className="flex items-center gap-0.5 rounded-full bg-stucco-shade py-0.5 pl-0.5 pr-2 text-xs">
              {recipe.ordered && <span className="grid size-4 place-items-center rounded-full bg-navy text-[10px] text-stucco">{i + 1}</span>}
              <IngredientIcon id={id} className="size-5" />
              {getIngredient(id).name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The card a tapped order slip opens under the rail: the dish, its ingredients and any twist. It
 * never pauses the game; it closes on a tap, or by itself after a few seconds, or when the order
 * is gone.
 * @param props.ticket - the order
 * @param props.onClose - dismiss the card
 */
function TicketInfo({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, INFO_MS);
    return () => window.clearTimeout(t);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-label="Order details"
      onClick={onClose}
      className="pointer-events-auto absolute inset-x-0 top-full z-30 mx-auto mt-1 flex max-w-sm flex-col gap-2 rounded-2xl bg-stucco p-3 text-navy shadow-[0_14px_28px_-10px_rgb(17_26_51/0.8)]"
    >
      {ticket.combo ? ticket.combo.recipes.map((id, i) => <RecipeInfo key={i} recipeId={id} served={ticket.combo!.done[i] === true} />) : <RecipeInfo recipeId={ticket.recipeId} />}
      {ticket.modifier && (
        <p className="flex items-center gap-2 text-sm">
          <span className="relative inline-flex h-5 w-9 shrink-0 items-center justify-center">
            <ModifierBadge modifier={ticket.modifier} />
          </span>
          {modifierLabel(ticket.modifier)}
        </p>
      )}
    </div>
  );
}

/** How long a tapped order's info card stays open by itself. Presentation only. */
const INFO_MS = 6000;

/**
 * The order rail. Orders that leave the game stay mounted just long enough to animate out; under
 * reduced motion (or before GSAP has loaded) they are removed at once.
 */
function TicketRail() {
  const tickets = useHud((s) => s.tickets);
  const [seen, setSeen] = useState(tickets);
  const [leaving, setLeaving] = useState<Ticket[]>([]);
  // Adjusting state during render (not in an effect) so a departing slip never unmounts for a frame.
  if (seen !== tickets) {
    setSeen(tickets);
    const gone = seen.filter((old) => !tickets.some((t) => t.id === old.id));
    if (gone.length > 0 && motion()) setLeaving((l) => [...l, ...gone.filter((g) => !l.some((x) => x.id === g.id))]);
  }
  const onGone = useCallback((id: number) => setLeaving((l) => l.filter((t) => t.id !== id)), []);
  // The slip whose info card is open; tapping the same slip again closes it.
  const [openId, setOpenId] = useState<number | null>(null);
  const onSelect = useCallback((id: number) => setOpenId((cur) => (cur === id ? null : id)), []);
  const onCloseInfo = useCallback(() => setOpenId(null), []);
  const openTicket = tickets.find((t) => t.id === openId);
  const ghosts = leaving.filter((g) => !tickets.some((t) => t.id === g.id));
  const rail = [...tickets, ...ghosts].sort((a, b) => a.id - b.id);
  return (
    <div className="relative w-full">
      <ul className="flex min-h-[86px] items-start justify-center gap-2 pt-1" aria-label="Orders">
        {rail.map((t) => (
          <TicketCard key={t.id} ticket={t} oldest={t.id === tickets[0]?.id} leaving={ghosts.includes(t)} onGone={onGone} onSelect={onSelect} />
        ))}
      </ul>
      {openTicket && <TicketInfo key={openTicket.id} ticket={openTicket} onClose={onCloseInfo} />}
      <WaveCue />
      <TruckCue />
    </div>
  );
}

/**
 * A short-lived pop-up over the kitchen: points for a served order, or a torn slip for a customer
 * who gave up.
 * @param props.pop - what happened
 */
function PopUp({ pop }: { pop: Pop }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap
      .timeline()
      .from(ref.current, { scale: 0.3, opacity: 0, duration: 0.25, ease: 'back.out(2.4)' })
      .to(ref.current, { y: -90, duration: 0.85, ease: 'power1.in' }, 0.2)
      .to(ref.current, { opacity: 0, duration: 0.3 }, 0.75);
  });
  return (
    <div ref={ref} className="absolute inset-x-0 top-1/4 flex flex-col items-center gap-1">
      {pop.kind === 'served' ? (
        <>
          <span className="outlined text-[4.5rem] font-black leading-none text-stucco tabular">+{pop.points}</span>
          {(pop.multiplier > 1 || pop.perfect) && (
            <span className="tag flex h-10 items-center gap-1.5 pl-3 pr-5 text-stat font-black" style={{ background: 'var(--color-coral)', color: 'var(--color-navy-deep)' }}>
              {pop.multiplier > 1 && `x${pop.multiplier}`}
              {pop.perfect && <Icon name="sparkle" className="size-7" />}
            </span>
          )}
        </>
      ) : (
        <span className="grid size-20 place-items-center rounded-full bg-red text-white shadow-[0_10px_18px_-8px_rgb(17_26_51/0.8)]">
          <Icon name="lost" className="size-12" />
        </span>
      )}
    </div>
  );
}

/**
 * The 3-2-1 before a level: a numeral set in a coral sun.
 * @param props.value - whole seconds left
 */
function Countdown({ value }: { value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from(ref.current, { scale: 1.7, opacity: 0, duration: 0.35, ease: 'expo.out' });
  });
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div ref={ref} className="grid size-48 place-items-center rounded-full bg-coral shadow-[0_20px_40px_-12px_rgb(17_26_51/0.7)]">
        <span className="-translate-y-2 text-giant font-black text-stucco" role="status" aria-label={`${value}`}>
          {value}
        </span>
      </div>
    </div>
  );
}

/**
 * The power meter, only on levels with a generator: a bolt and one cell per power unit. Status is
 * never colour alone: the load is the NUMBER of filled cells, a warning adds a pulsing alert mark
 * and a rising tone, and a blown fuse swaps the bolt for a crossed-out one with hazard stripes.
 */
function PowerMeterBar() {
  const power = useHud((s) => s.power);
  const ref = useRef<HTMLDivElement>(null);
  const warning = Boolean(power?.warning);
  const blown = Boolean(power?.blown);

  useEffect(() => {
    if (warning) powerFeedback('warn');
  }, [warning]);

  useMotion(
    ref,
    (gsap) => {
      if (warning || blown) gsap.to(ref.current, { scale: 1.08, duration: 0.3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    [warning, blown],
    { late: true },
  );

  if (!power || !Number.isFinite(power.capacity)) return null;
  const cells = Array.from({ length: power.capacity }, (_, i) => i);
  const label = blown ? 'Power out, reset the fuse box' : warning ? 'Power nearly full' : `Power ${power.load} of ${power.capacity}`;
  return (
    <div ref={ref} role="status" aria-label={label} className="flex h-11 items-center gap-1.5 rounded-full bg-navy px-3 text-stucco">
      <Icon name={blown ? 'lost' : 'bolt'} className="size-6 shrink-0" />
      <div className="flex gap-1">
        {cells.map((i) => (
          <span
            key={i}
            className="h-4 w-2.5 rounded-[2px] border-2 border-stucco"
            style={{
              background: blown
                ? 'repeating-linear-gradient(135deg, var(--color-red) 0 3px, var(--color-navy) 3px 6px)'
                : i < power.load
                  ? 'var(--color-stucco)'
                  : 'transparent',
            }}
          />
        ))}
      </div>
      {(warning || blown) && <Icon name="alert" className="size-5 shrink-0 text-gold" />}
    </div>
  );
}

/**
 * Combo, score and clock. Each re-animates when its value changes.
 * @param props.onPause - opens the pause menu
 */
function Corners({ onPause }: { onPause: () => void }) {
  const streak = useHud((s) => s.streak);
  const remainingSec = useHud((s) => s.remainingSec);
  const rush = useHud((s) => s.rush);
  const score = useHud((s) => s.score);
  const multiplier = Math.min(4, 1 + streak);
  const comboRef = useRef<HTMLSpanElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);

  useMotion(
    comboRef,
    (gsap) => {
      if (multiplier > 1) gsap.from(comboRef.current, { scale: 2.2, duration: 0.4, ease: 'back.out(2)' });
    },
    [multiplier],
  );
  useMotion(
    scoreRef,
    (gsap) => {
      if (score > 0) gsap.from(scoreRef.current, { scale: 1.5, duration: 0.35, ease: 'back.out(2)' });
    },
    [score],
  );
  // Rush throbs; the tag's colour and its bolt icon change too, so motion is not the only cue.
  useMotion(
    clockRef,
    (gsap) => {
      if (rush) gsap.to(clockRef.current, { scale: 1.1, duration: 0.45, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    },
    [rush],
    { late: true },
  );

  return (
    <div className="flex w-full items-end justify-between">
      <div className="flex flex-col items-start gap-2.5">
        <Pill tone={multiplier > 1 ? 'coral' : 'stucco'} label={`Combo times ${multiplier}`}>
          <Icon name="flame" className={`size-6 ${multiplier > 1 ? '' : 'opacity-40'}`} />
          <span ref={comboRef} className="inline-block">
            x{multiplier}
          </span>
        </Pill>
        <PowerMeterBar />
        {/* A plain number: stars are shown only on the results screen. */}
        <Pill label={`Score ${score}`} className="!h-14 !text-[2.25rem]">
          <span ref={scoreRef} className="inline-block min-w-[2ch] text-center">
            {score}
          </span>
        </Pill>
      </div>
      <div className="flex flex-col items-end gap-3">
        <div ref={clockRef}>
          <Pill tone={rush ? 'red' : 'navy'} label={rush ? `Rush, ${clock(remainingSec)} left` : `${clock(remainingSec)} left`}>
            <Icon name={rush ? 'bolt' : 'clock'} className="size-6" />
            <span>{clock(remainingSec)}</span>
          </Pill>
        </div>
        <IconButton icon="pause" aria-label="Pause" diameter={64} onClick={onPause} className="pointer-events-auto" />
      </div>
    </div>
  );
}

/**
 * Heads-up display over the 3D kitchen: order rail on top, score and combo bottom-left, timer and
 * Pause bottom-right (thumb zone), pop-ups and the countdown in the middle. Everything sits on a
 * solid plate or edged type so it stays legible over any scene. The layer ignores pointer events,
 * except the pause button, so taps reach the kitchen.
 * @param props.onPause - opens the pause menu
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const countdown = useHud((s) => s.countdown);
  const pops = useHud((s) => s.pops);
  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center px-3"
      style={{ paddingTop: 'max(10px, env(safe-area-inset-top))', paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <TicketRail />

      <div className="relative w-full flex-1">
        {pops.map((p) => (
          <PopUp key={p.id} pop={p} />
        ))}
        {countdown > 0 && <Countdown key={countdown} value={countdown} />}
      </div>

      {/* Bottom corners keep the middle of the screen (the kitchen) clear, Pause under the thumb. */}
      <Corners onPause={onPause} />
    </div>
  );
}
