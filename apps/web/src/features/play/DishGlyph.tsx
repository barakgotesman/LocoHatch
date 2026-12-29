import type { ReactNode } from 'react';
import { IngredientIcon } from '../../components';

/** Pixel size of a glyph box. `lg` is the info card, `md` a single order, `sm` one part of a combo. */
const BOX = { lg: { w: 128, h: 100 }, md: { w: 56, h: 44 }, sm: { w: 40, h: 31 } } as const;

/** Drawing grid every glyph is laid out on; the box only scales it. */
const GRID = { w: 56, h: 44 };
/** Thin navy edge, the same one the ingredient icons use, so both read as one family. */
const INK = '#1d2b4f';
const EDGE = { stroke: INK, strokeWidth: 1.2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** What one drawn layer needs: its height on the grid and how to paint it at a given spot. */
interface LayerArt {
  /** Height the layer adds to the stack, in grid units. */
  h: number;
  /** Paint the layer with its bottom at `y`, centred on `cx`, `w` wide. */
  draw: (cx: number, y: number, w: number) => ReactNode;
}

/**
 * A wavy horizontal line, the shape of a sauce drizzle or lettuce frill.
 * @param x0 - left end
 * @param x1 - right end
 * @param y - middle height
 * @param amp - wave height
 * @param waves - number of crests
 * @returns an SVG path `d` string
 */
function wave(x0: number, x1: number, y: number, amp: number, waves: number): string {
  const step = (x1 - x0) / (waves * 2);
  let d = `M${x0} ${y}`;
  for (let i = 0; i < waves * 2; i += 1) d += ` q${step / 2} ${i % 2 === 0 ? -amp : amp} ${step} 0`;
  return d;
}

/**
 * A flat rounded slab, the base shape of most fillings.
 * @param h - slab height
 * @param fill - colour
 * @param extra - optional pieces drawn on top of the slab
 * @returns layer art
 */
function slab(h: number, fill: string, extra?: (cx: number, y: number, w: number) => ReactNode): LayerArt {
  return {
    h,
    draw: (cx, y, w) => (
      <g>
        <rect x={cx - w / 2} y={y - h} width={w} height={h} rx={Math.min(h / 2, 3)} fill={fill} {...EDGE} />
        {extra?.(cx, y, w)}
      </g>
    ),
  };
}

/** The bun's lower half, plain or toasted. */
const heel = (fill: string): LayerArt => slab(6, fill);

/**
 * The bun's top half: a dome with seeds, tinted for a toasted bun.
 * @param fill - dome colour
 * @returns layer art
 */
function crown(fill: string): LayerArt {
  return {
    h: 11,
    draw: (cx, y, w) => (
      <g>
        <path d={`M${cx - w / 2} ${y} C${cx - w / 2} ${y - 15} ${cx + w / 2} ${y - 15} ${cx + w / 2} ${y} Z`} fill={fill} {...EDGE} />
        <g fill="#fff8ea">
          <ellipse cx={cx - 6} cy={y - 6} rx="1.5" ry="0.9" />
          <ellipse cx={cx + 1} cy={y - 8} rx="1.5" ry="0.9" />
          <ellipse cx={cx + 7} cy={y - 5.5} rx="1.5" ry="0.9" />
        </g>
      </g>
    ),
  };
}

/** Layer art by ingredient id. Each has its own colour and silhouette so a dish reads without text. */
const LAYERS: Record<string, LayerArt> = {
  patty: slab(6, '#8b4a2b'),
  steak: slab(6, '#9a3b2e'),
  cheese: {
    h: 3.5,
    draw: (cx, y, w) => (
      <g>
        <rect x={cx - w / 2 - 1} y={y - 3} width={w + 2} height={3} rx="1" fill="#ffd23f" {...EDGE} />
        <path d={`M${cx - 5} ${y} l3 3.5 l3 -3.5 Z`} fill="#ffd23f" {...EDGE} />
      </g>
    ),
  },
  lettuce: {
    h: 4,
    draw: (cx, y, w) => <path d={`${wave(cx - w / 2 - 2, cx + w / 2 + 2, y - 2.2, 2.2, 4)} v3 h${-(w + 4)} Z`} fill="#69d35b" {...EDGE} />,
  },
  tomato: slab(4, '#ff5346', (cx, y) => <circle cx={cx} cy={y - 2} r="0.9" fill="#fff3c4" />),
  onion: slab(3.5, '#d79bd0'),
  sauce: {
    h: 3,
    draw: (cx, y, w) => {
      const d = wave(cx - w / 2 + 2, cx + w / 2 - 2, y - 1.5, 1.6, 3);
      return (
        <g fill="none" strokeLinecap="round">
          <path d={d} stroke={INK} strokeWidth="4" />
          <path d={d} stroke="#e8452c" strokeWidth="2.2" />
        </g>
      );
    },
  },
  pita: { h: 5, draw: (cx, y, w) => <rect x={cx - w / 2 - 2} y={y - 5} width={w + 4} height={5} rx="2.5" fill="#f3d7a6" {...EDGE} /> },
  hummus: slab(4, '#f7e9c0'),
  eggplant: slab(4, '#6b4585'),
  egg: {
    h: 5,
    draw: (cx, y, w) => (
      <g>
        <ellipse cx={cx} cy={y - 2.6} rx={w * 0.38} ry="2.6" fill="#fffdf5" {...EDGE} />
        <circle cx={cx} cy={y - 3.2} r="2" fill="#ffc928" {...EDGE} strokeWidth="0.8" />
      </g>
    ),
  },
  falafel: {
    h: 7,
    draw: (cx, y) => (
      <g fill="#8a6a2f" {...EDGE}>
        <circle cx={cx - 7} cy={y - 3.4} r="3.4" />
        <circle cx={cx + 7} cy={y - 3.4} r="3.4" />
        <circle cx={cx} cy={y - 4.2} r="3.8" />
      </g>
    ),
  },
  tahini: {
    h: 2.5,
    draw: (cx, y, w) => {
      const d = wave(cx - w / 2 + 3, cx + w / 2 - 3, y - 1.3, 1.2, 4);
      return (
        <g fill="none" strokeLinecap="round">
          <path d={d} stroke={INK} strokeWidth="3.6" />
          <path d={d} stroke="#f0e2c0" strokeWidth="2" />
        </g>
      );
    },
  },
};

/** Ingredients drawn as a layer in the stack. Everything else (fries, drinks, pizza, fish) keeps its own icon. */
const BUN = new Set(['bun', 'toastedBun']);

/**
 * Whether an ingredient is drawn as a stack layer.
 * @param id - ingredient id
 * @returns true for buns and every filling that has layer art
 */
function isLayer(id: string): boolean {
  return BUN.has(id) || id in LAYERS;
}

/**
 * The bottom-to-top list of layers for a dish. A bun puts its heel at the bottom and its crown on
 * top; a pita is the base the rest sit on, whatever order the recipe lists it in.
 * @param ids - the layer ingredient ids, in recipe order
 * @returns the art for each layer, bottom first
 */
function stackOf(ids: readonly string[]): LayerArt[] {
  const bun = ids.find((id) => BUN.has(id));
  const rest = ids.filter((id) => !BUN.has(id)).sort((a, b) => Number(b === 'pita') - Number(a === 'pita'));
  const toasted = bun === 'toastedBun';
  return [
    ...(bun ? [heel(toasted ? '#e5b25c' : '#f9cf7d')] : []),
    ...rest.map((id) => LAYERS[id]!),
    ...(bun ? [crown(toasted ? '#d08a2e' : '#f5a742')] : []),
  ];
}

/**
 * One finished dish drawn as a single small picture, with no plate: the dish as layers seen from
 * the side (bun, patty, cheese, lettuce...), exactly as it will look when built. Dishes made of one
 * ready-made thing (pizza, fries, a drink) show that thing's icon, and sides next to a stack sit
 * beside it. An ordered dish draws its layers in its required order. Purely presentational.
 * @param props.items - ingredient ids of the dish (in build order when ordered)
 * @param props.ordered - kept for callers; the layers already follow the order they are given
 * @param props.size - `lg` info card, `md` a whole order, `sm` one part of a combo
 */
export function DishGlyph({ items, size = 'md' }: { items: readonly string[]; ordered?: boolean; size?: 'lg' | 'md' | 'sm' }) {
  const { w, h } = BOX[size];
  const layers = items.filter(isLayer);
  const icons = items.filter((id) => !isLayer(id));
  const stack = stackOf(layers);
  const sideBySide = stack.length > 0 && icons.length > 0;
  const stackW = sideBySide ? 28 : 36;
  const cx = sideBySide ? 17 : GRID.w / 2;
  const total = stack.reduce((sum, l) => sum + l.h - 0.8, 0);
  // A tall dish shrinks to stay inside the box instead of growing past it.
  const fit = Math.min(1, (GRID.h - 3) / Math.max(total, 1));
  let y = GRID.h - 1;
  const drawn = stack.map((layer, i) => {
    const node = <g key={i}>{layer.draw(cx / fit, y / fit, stackW / fit)}</g>;
    y -= (layer.h - 0.8) * fit;
    return node;
  });
  const scale = w / GRID.w;
  const iconPx = Math.round((sideBySide ? 24 : stack.length === 0 && icons.length === 1 ? 40 : 26) * scale);

  return (
    <div className="relative shrink-0" style={{ width: w, height: h }} aria-hidden="true">
      {stack.length > 0 && (
        <svg viewBox={`0 0 ${GRID.w} ${GRID.h}`} className="absolute inset-0 size-full overflow-visible">
          <g transform={`scale(${fit})`}>{drawn}</g>
        </svg>
      )}
      {icons.length > 0 && (
        <div className={`absolute flex items-end justify-center ${sideBySide ? 'bottom-0 right-0 flex-col gap-0.5' : 'inset-0 gap-0.5'}`} style={sideBySide ? { width: iconPx } : undefined}>
          {icons.map((id, i) => (
            <span key={i} className="shrink-0" style={{ width: iconPx, height: iconPx }}>
              <IngredientIcon id={id} className="size-full" />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
