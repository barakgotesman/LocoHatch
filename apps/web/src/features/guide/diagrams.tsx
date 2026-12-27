/**
 * Hand-drawn diagrams for the How to play screen, in the poster palette: flat colour, no outlines,
 * shape as well as colour for every state. They are static on purpose (nothing here moves, so
 * reduced motion needs no special case) and each one names itself for screen readers.
 */
import type { CSSProperties, ReactNode } from 'react';
import { Icon, IngredientIcon, Stars } from '../../components';

const NAVY = 'var(--color-navy)';
const CORAL = 'var(--color-coral)';
const SEA = 'var(--color-sea)';
const TILE = 'var(--color-stucco-shade)';
const GOLD = 'var(--color-gold)';

/**
 * The frame every diagram shares: a sand-coloured panel with a rounded corner.
 * @param props.label - what the picture shows, for screen readers
 * @param props.children - the drawing, on a 200 x 130 grid
 */
function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 200 130" role="img" aria-label={label} className="block h-auto w-full rounded-[14px] rounded-tr-[36px] bg-sand" fontWeight="900">
      {children}
    </svg>
  );
}

/** A floor tile of the kitchen grid. */
function Tile({ col, row, fill = TILE }: { col: number; row: number; fill?: string }) {
  return <rect x={7 + col * 38} y={10 + row * 38} width="34" height="34" rx="5" fill={fill} />;
}

/** Centre of a tile, for placing things on it. */
function at(col: number, row: number): { x: number; y: number } {
  return { x: 7 + col * 38 + 17, y: 10 + row * 38 + 17 };
}

/** The chef: a coral body with a white toque. */
function Chef({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="11" fill={CORAL} />
      <path d="M-7-3.500a4.500 4.500 0 0 1 2.500-8 5 5 0 0 1 9 0 4.500 4.500 0 0 1 2.500 8Z" fill="#fff" />
      <rect x="-7" y="-4" width="14" height="3.500" fill="#fff" />
    </g>
  );
}

/** A tap ripple: rings spreading out from a point. */
function Ripple({ x, y }: { x: number; y: number }) {
  return (
    <g fill="none" stroke={CORAL} strokeWidth="2.500">
      <circle cx={x} cy={y} r="5" fill={CORAL} stroke="none" />
      <circle cx={x} cy={y} r="10" opacity="0.8" />
      <circle cx={x} cy={y} r="15" opacity="0.4" />
    </g>
  );
}

/** A numbered queue dot. */
function Dot({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="9.500" fill={NAVY} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fill="#fff">
        {n}
      </text>
    </g>
  );
}

/** Tap a tile to walk; up to three taps queue up as numbered dots. */
export function TapDiagram() {
  const a = at(0, 1);
  const p1 = at(2, 0);
  const p2 = at(3, 2);
  const p3 = at(4, 1);
  return (
    <Panel label="Tap tiles and the chef walks to each in turn. Taps queue as numbered dots, up to three.">
      {[0, 1, 2, 3, 4].flatMap((c) => [0, 1, 2].map((r) => <Tile key={`${c}${r}`} col={c} row={r} />))}
      <polyline points={`${a.x},${a.y} ${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`} fill="none" stroke={SEA} strokeWidth="3.500" strokeDasharray="2 7" strokeLinecap="round" />
      <Chef x={a.x} y={a.y} />
      <Ripple x={p1.x} y={p1.y} />
      <Dot x={p1.x} y={p1.y} n={1} />
      <Dot x={p2.x} y={p2.y} n={2} />
      <Dot x={p3.x} y={p3.y} n={3} />
    </Panel>
  );
}

/** Double-tap the floor to dash: two taps, then a fast streak across. */
export function DashDiagram() {
  const a = at(0, 1);
  const b = at(4, 1);
  return (
    <Panel label="Double-tap a tile: the chef dashes there fast.">
      {[0, 1, 2, 3, 4].map((c) => (
        <Tile key={c} col={c} row={1} />
      ))}
      <g stroke={SEA} strokeWidth="4" strokeLinecap="round">
        <path d="M30 56h34M26 65h44M30 74h34" opacity="0.55" />
      </g>
      <path d="M78 65h58m-12-12 14 12-14 12" fill="none" stroke={SEA} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <Chef x={a.x} y={a.y} />
      <Ripple x={b.x} y={b.y} />
      <circle cx={b.x} cy={b.y - 31} r="11" fill={GOLD} />
      <text x={b.x} y={b.y - 25} textAnchor="middle" fontSize="17" fill={NAVY}>
        2x
      </text>
    </Panel>
  );
}

/** Hold your chef to clear the queue: a filling ring, then the numbered dots vanish. */
export function HoldDiagram() {
  return (
    <Panel label="Press and hold your chef to clear the queue of taps.">
      <g transform="translate(52 70)">
        <circle r="30" fill="none" stroke={TILE} strokeWidth="7" />
        <circle r="30" fill="none" stroke={CORAL} strokeWidth="7" strokeLinecap="round" strokeDasharray="140 190" transform="rotate(-90)" />
        <Chef x={0} y={0} />
      </g>
      <g>
        <Dot x={122} y={34} n={1} />
        <Dot x={146} y={34} n={2} />
        <Dot x={170} y={34} n={3} />
        <path d="M146 52v14m-7-6 7 7 7-7" fill="none" stroke={SEA} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        {[122, 146, 170].map((x) => (
          <circle key={x} cx={x} cy={95} r="9.500" fill="none" stroke={NAVY} strokeWidth="2.500" strokeDasharray="4 4" opacity="0.6" />
        ))}
      </g>
    </Panel>
  );
}

/** Ticket anatomy: ingredients on a slip and a patience bar that shrinks. */
export function TicketsDiagram() {
  const slips = [
    { items: ['bun', 'patty'], patience: 86 },
    { items: ['bun', 'patty', 'cheese'], patience: 48 },
    { items: ['fries'], patience: 18 },
  ];
  return (
    <div role="img" aria-label="Order tickets in a row. Each shows its dish and a patience bar that runs down." className="grid grid-cols-3 gap-2 rounded-[14px] rounded-tr-[36px] bg-sand p-3">
      {slips.map((slip, i) => (
        <div key={i} className="flex flex-col overflow-hidden rounded-xl bg-white shadow-[0_8px_12px_-8px_rgb(17_26_51/0.7)]">
          <span className="h-2.5 bg-coral" aria-hidden />
          <div className="flex min-h-14 flex-wrap items-center justify-center gap-0.5 p-1.5" aria-hidden>
            {slip.items.map((id) => (
              <IngredientIcon key={id} id={id} className="size-7" />
            ))}
          </div>
          <div className="mx-2 mb-2 flex items-center gap-1" aria-hidden>
            <Icon name="clock" className={`size-4 shrink-0 ${slip.patience < 25 ? 'text-red' : 'text-sea'}`} />
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-stucco-shade">
              <span className={`block h-full rounded-full ${slip.patience < 25 ? 'bg-red' : 'bg-sea'}`} style={{ width: `${slip.patience}%` }} />
            </span>
            {slip.patience < 25 && <Icon name="alert" className="size-4 shrink-0 text-red" />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Streak: in-order serves climb a ladder of multipliers; out of order drops back to x1. */
export function StreakDiagram() {
  const ladder = [1, 2, 3, 4];
  return (
    <div
      role="img"
      aria-label="Serving the oldest ticket first climbs from 1x to 4x. Serving a newer ticket first, or a customer leaving, drops you back to 1x."
      className="flex flex-col gap-3 rounded-[14px] rounded-tr-[36px] bg-sand p-3"
    >
      <div className="flex items-end justify-center gap-2" aria-hidden>
        {ladder.map((n) => (
          <div key={n} className="flex flex-col items-center gap-1">
            <span className="tag grid min-w-12 place-items-center py-1 pl-2 pr-3 text-stat font-black" style={{ '--face': n === 4 ? 'var(--color-gold)' : 'var(--color-navy)', '--label': n === 4 ? 'var(--color-navy-deep)' : 'var(--color-stucco)' } as CSSProperties}>
              {n}x
            </span>
            <span className="w-11 rounded-t-md bg-sea" style={{ height: 14 + n * 14 }} />
          </div>
        ))}
        <Icon name="check" className="mb-2 ml-1 size-8 text-palm" />
      </div>
      <div className="flex items-center justify-center gap-2 border-t-2 border-dashed border-navy/25 pt-3" aria-hidden>
        <span className="tag grid place-items-center py-1 pl-2 pr-3 text-stat font-black">3x</span>
        <Icon name="next" className="size-6 text-navy" />
        <span className="grid size-9 place-items-center rounded-full bg-red text-white">
          <Icon name="sad" className="size-6" />
        </span>
        <Icon name="next" className="size-6 text-navy" />
        <span className="tag grid place-items-center py-1 pl-2 pr-3 text-stat font-black [--face:var(--color-red)] [--label:#fff]">1x</span>
      </div>
    </div>
  );
}

/** Stars: score fills a bar with three marks; the first mark is always reachable. */
export function StarsDiagram() {
  return (
    <div role="img" aria-label="A score bar with three marks. Reaching each mark earns a star." className="flex flex-col items-center gap-3 rounded-[14px] rounded-tr-[36px] bg-sand p-4">
      <Stars earned={2} size={44} />
      <div className="relative h-5 w-full overflow-hidden rounded-full bg-stucco-shade" aria-hidden>
        <span className="block h-full w-[64%] rounded-full bg-sea" />
        {[33, 66, 99].map((pos, i) => (
          <span key={pos} className="absolute inset-y-0 w-1 -translate-x-1 bg-navy" style={{ left: `${pos}%` }}>
            <span className="sr-only">{i + 1}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Burning: raw to cooked to burnt, and burnt goes to the bin. */
export function BurnDiagram() {
  const stage = (icon: 'hourglass' | 'check' | 'flame', badge: string) => (
    <div className="flex flex-col items-center gap-1.5">
      <span className="relative grid size-16 place-items-center rounded-2xl bg-white">
        <IngredientIcon id="patty" className="size-10" />
        <span className={`absolute -right-2 -top-2 grid size-8 place-items-center rounded-full ${badge}`}>
          <Icon name={icon} className="size-5" />
        </span>
      </span>
    </div>
  );
  return (
    <div role="img" aria-label="A patty cooks, is ready, then burns if left too long. A burnt patty goes in the trash." className="flex items-center justify-center gap-2 rounded-[14px] rounded-tr-[36px] bg-sand p-4" >
      {stage('hourglass', 'bg-sea text-white')}
      <Icon name="chevron" className="size-5 text-navy" />
      {stage('check', 'bg-palm text-white')}
      <Icon name="chevron" className="size-5 text-navy" />
      {stage('flame', 'bg-red text-white')}
      <Icon name="next" className="size-6 text-navy" />
      <span className="grid size-16 place-items-center rounded-2xl bg-navy text-stucco">
        <Icon name="trash" className="size-9" />
      </span>
    </div>
  );
}

/** Co-op: two chefs, each a different shape and colour, sharing one kitchen. */
export function TogetherDiagram() {
  return (
    <Panel label="Two chefs in one kitchen, each with their own colour and shape.">
      {[0, 1, 2, 3, 4].flatMap((c) => [0, 1, 2].map((r) => <Tile key={`${c}${r}`} col={c} row={r} />))}
      <g transform="translate(45 48)">
        <circle r="16" fill="var(--color-chef-red)" />
        <Chef x={0} y={0} />
      </g>
      <g transform="translate(155 82)">
        <rect x="-16" y="-16" width="32" height="32" rx="4" fill="var(--color-chef-blue)" />
        <path d="M-7-3.500a4.500 4.500 0 0 1 2.500-8 5 5 0 0 1 9 0 4.500 4.500 0 0 1 2.500 8Z" fill="#fff" />
        <rect x="-7" y="-4" width="14" height="3.500" fill="#fff" />
      </g>
      <path d="M72 60q28 24 56 22" fill="none" stroke={SEA} strokeWidth="3.500" strokeDasharray="2 7" strokeLinecap="round" />
    </Panel>
  );
}

/** A card in a flow: a white tile holding one picture. */
function Step({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${dark ? 'bg-navy text-stucco' : 'bg-white'}`}>{children}</span>;
}

/** Cooking: chop at the board, and put patties on the grill; both end in a tick. */
export function CookDiagram() {
  return (
    <div role="img" aria-label="Lettuce on the board is chopped with a knife until done. A patty on the grill cooks by itself until it is ready." className="flex flex-col items-center gap-3 rounded-[14px] rounded-tr-[36px] bg-sand p-4">
      <div className="flex items-center gap-1.5" aria-hidden>
        <Step>
          <IngredientIcon id="lettuce" className="size-9" />
        </Step>
        <Icon name="chevron" className="size-5 text-navy" />
        <Step dark>
          <Icon name="knife" className="size-8" />
        </Step>
        <Icon name="chevron" className="size-5 text-navy" />
        <Step>
          <Icon name="check" className="size-8 text-palm" />
        </Step>
      </div>
      <div className="flex items-center gap-1.5" aria-hidden>
        <Step>
          <IngredientIcon id="patty" className="size-9" />
        </Step>
        <Icon name="chevron" className="size-5 text-navy" />
        <Step dark>
          <Icon name="hourglass" className="size-8" />
        </Step>
        <Icon name="chevron" className="size-5 text-navy" />
        <Step>
          <Icon name="check" className="size-8 text-palm" />
        </Step>
      </div>
    </div>
  );
}

/** Serving: stack the dish on a plate, then carry it to the hatch bell. */
export function ServeDiagram() {
  return (
    <div role="img" aria-label="Ingredients are stacked on a plate, then the plate is carried to the hatch and its bell rings." className="flex items-center justify-center gap-1.5 rounded-[14px] rounded-tr-[36px] bg-sand p-4">
      <span className="flex size-20 shrink-0 flex-wrap content-center items-center justify-center gap-0.5 rounded-full bg-white p-2" aria-hidden>
        <IngredientIcon id="bun" className="size-7" />
        <IngredientIcon id="patty" className="size-7" />
        <IngredientIcon id="cheese" className="size-7" />
      </span>
      <Icon name="next" className="size-7 text-navy" />
      <Step dark>
        <Icon name="bell" className="size-9 text-gold" />
      </Step>
      <Icon name="check" className="size-8 text-palm" />
    </div>
  );
}
