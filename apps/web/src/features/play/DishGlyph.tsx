import { IngredientIcon } from '../../components';

/** Pixel size of a glyph box. `md` is a single order, `sm` is one part of a combo. */
const BOX = { md: { w: 56, h: 44 }, sm: { w: 40, h: 30 } } as const;

/** Icon rows for a flat (unordered) dish, by item count: how many icons sit on each row. */
const ROWS: Record<number, number[]> = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] };

/**
 * Icon size as a fraction of the box width, by item count. Fewer items get bigger icons so a
 * single dish stays readable at a glance; six items still fit the plate.
 * @param n - number of items
 * @returns fraction of the box width
 */
function iconFrac(n: number): number {
  if (n <= 1) return 0.62;
  if (n === 2) return 0.46;
  if (n <= 4) return 0.4;
  return 0.32;
}

/**
 * One finished dish drawn as a single small picture: a plate with the recipe's items on it. An
 * unordered dish lays its items out on the plate in rows; an ordered dish (`ordered`) stacks them
 * bottom first with overlap, so the build order reads without any text. Purely presentational.
 * @param props.items - ingredient ids, in the order they should be drawn (bottom first when ordered)
 * @param props.ordered - draw as an overlapping stack instead of a laid-out plate
 * @param props.size - `md` for a whole order, `sm` for one part of a combo
 */
export function DishGlyph({ items, ordered = false, size = 'md' }: { items: readonly string[]; ordered?: boolean; size?: 'md' | 'sm' }) {
  const { w, h } = BOX[size];
  const n = items.length;
  const icon = Math.round(w * iconFrac(n));
  // The plate is a flat oval along the bottom; items sit on it.
  const plateH = Math.round(h * 0.34);
  const cells: { id: string; x: number; y: number; px: number; key: number }[] = [];

  if (ordered) {
    // Stack: each layer a little higher than the one below, shrinking the icons for tall dishes.
    const px = Math.round(w * (n <= 3 ? 0.5 : n === 4 ? 0.42 : 0.34));
    const avail = h - plateH * 0.55;
    const step = n > 1 ? Math.min(px * 0.45, (avail - px) / (n - 1)) : 0;
    items.forEach((id, i) => cells.push({ id, key: i, px, x: (w - px) / 2, y: h - plateH * 0.45 - px - i * step }));
  } else {
    const rows = ROWS[Math.min(6, Math.max(1, n))] ?? [n];
    const rowH = icon * 0.82;
    const top = h - plateH * 0.45 - icon - (rows.length - 1) * rowH;
    let k = 0;
    rows.forEach((count, r) => {
      const gap = icon * 0.92;
      const left = (w - (count - 1) * gap - icon) / 2;
      for (let c = 0; c < count && k < n; c += 1, k += 1) cells.push({ id: items[k]!, key: k, px: icon, x: left + c * gap, y: top + r * rowH });
    });
  }

  return (
    <div className="relative shrink-0" style={{ width: w, height: h }} aria-hidden="true">
      <svg viewBox="0 0 56 15" className="absolute inset-x-0 bottom-0 w-full" style={{ height: plateH }} preserveAspectRatio="none">
        <ellipse cx="28" cy="7.5" rx="27" ry="7" className="fill-white stroke-navy" strokeWidth="1.6" />
        <ellipse cx="28" cy="7.5" rx="19" ry="4.2" className="fill-none stroke-navy/30" strokeWidth="1" />
      </svg>
      {cells.map((c) => (
        <span key={c.key} className="absolute" style={{ left: c.x, top: c.y, width: c.px, height: c.px }}>
          <IngredientIcon id={c.id} className="size-full" />
        </span>
      ))}
    </div>
  );
}
