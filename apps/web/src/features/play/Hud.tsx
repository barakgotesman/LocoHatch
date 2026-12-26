import { getRecipe } from '@loco/shared';
import type { Ticket } from '@loco/shared';
import { useHud } from './hudStore';

/** Greybox icons. Real art replaces these in the art milestone. */
const ICON: Record<string, string> = { bun: '🍞', patty: '🥩', lettuce: '🥬', tomato: '🍅', cheese: '🧀', fries: '🍟' };

/**
 * Seconds as m:ss.
 * @param sec - whole seconds
 * @returns formatted clock
 */
function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/**
 * One order card: icon strip plus a patience bar. The oldest ticket gets a gold frame and a
 * notch marker, because serving it is what keeps the streak alive.
 * @param props.ticket - the order
 * @param props.oldest - whether it is the oldest open order
 */
function TicketCard({ ticket, oldest }: { ticket: Ticket; oldest: boolean }) {
  const recipe = getRecipe(ticket.recipeId);
  const frac = Math.max(0, ticket.remainingTicks / ticket.patienceTicks);
  const urgent = frac < 0.25;
  const color = frac > 0.5 ? '#4ADE80' : frac > 0.25 ? '#FACC15' : '#F87171';
  return (
    <div
      className={`relative min-w-[88px] rounded-xl bg-white p-2 text-slate-900 shadow-lg ${oldest ? 'ring-4 ring-amber-400' : ''} ${urgent ? 'animate-pulse' : ''}`}
    >
      {oldest && <div className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-amber-400" aria-hidden />}
      {/* Longer recipes shrink their icons so three tickets still fit a narrow phone. */}
      <div className={`flex justify-center gap-1 leading-none ${recipe.items.length > 2 ? 'text-xl' : 'text-2xl'}`}>
        {recipe.items.map((id, i) => (
          <span key={i}>{ICON[id] ?? '?'}</span>
        ))}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full" style={{ width: `${frac * 100}%`, background: color }} />
      </div>
    </div>
  );
}

type PillTone = 'dark' | 'gold' | 'alert';
const PILL_TONE: Record<PillTone, string> = {
  dark: 'bg-black/55 text-white',
  gold: 'bg-amber-400 text-slate-900',
  alert: 'animate-pulse bg-rose-600 text-white',
};

/** Pill used for score, combo and timer. The tone sets both background and text so contrast never depends on class order. */
function Pill({ children, tone = 'dark' }: { children: React.ReactNode; tone?: PillTone }) {
  return <div className={`rounded-full px-4 py-1.5 text-lg font-bold tabular-nums backdrop-blur ${PILL_TONE[tone]}`}>{children}</div>;
}

/**
 * Heads-up display: order cards on top, score/combo/timer pills, pause, countdown and pop-ups.
 * @param props.onPause - opens the pause menu
 */
export function Hud({ onPause }: { onPause: () => void }) {
  const { tickets, score, streak, remainingSec, rush, countdown, pops } = useHud();
  const multiplier = Math.min(4, 1 + streak);
  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center"
      style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      <div className="flex min-h-[72px] gap-2">
        {tickets.map((t, i) => (
          <TicketCard key={t.id} ticket={t} oldest={i === 0} />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Pill>★ {score}</Pill>
        <Pill tone={multiplier > 1 ? 'gold' : 'dark'}>🔥 x{multiplier}</Pill>
        <Pill tone={rush ? 'alert' : 'dark'}>{rush ? '⚡ ' : '⏱ '}{clock(remainingSec)}</Pill>
      </div>

      <div className="relative flex-1 w-full">
        {pops.map((p) => (
          <div key={p.id} className="pop absolute left-1/2 top-1/3 -translate-x-1/2 text-3xl font-extrabold text-amber-300 drop-shadow-lg">
            {p.text}
          </div>
        ))}
        {countdown > 0 && (
          <div key={countdown} className="pop absolute inset-0 grid place-items-center text-9xl font-black text-white drop-shadow-2xl">
            {countdown}
          </div>
        )}
      </div>

      <div className="flex w-full justify-end px-4">
        <button
          type="button"
          aria-label="Pause"
          onClick={onPause}
          className="pointer-events-auto grid h-14 w-14 place-items-center rounded-full bg-black/55 text-2xl backdrop-blur active:scale-95"
        >
          ⏸
        </button>
      </div>
    </div>
  );
}
