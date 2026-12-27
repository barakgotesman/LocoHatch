import { Suspense, lazy, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { CHEF_SKINS, CHEF_SKIN_IDS, HAT_COLORS } from '@loco/shared';
import type { ChefColor, ChefLook } from '@loco/shared';
import { Icon, IconButton } from '../../components';

/** The 3D canvas is a separate chunk so three.js is only fetched when a skin picker opens. */
const SkinPreview = lazy(async () => ({ default: (await import('./SkinStage')).SkinPreview }));

/** Horizontal drag, in px, that counts as a swipe rather than a tap. */
const SWIPE_PX = 36;

/**
 * Black or white label for a swatch, whichever reads on it (the selected check mark).
 * @param hex - swatch colour
 * @returns a CSS colour
 */
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const luma = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return luma > 0.6 ? '#111A33' : '#FFFFFF';
}

/**
 * Skin carousel: one 3D canvas showing the selected chef slowly turning between its neighbours,
 * previous and next arrows, swipe and keyboard arrows, a position strip, and the hat colour
 * swatches. Controlled: the owner stores the look and decides where to save it.
 * @param props.look - selected skin and hat colour
 * @param props.seat - seat colour, used for the jacket in the preview
 * @param props.onChange - called with the new look on every change
 */
export function SkinCarousel({ look, seat, onChange }: { look: ChefLook; seat: ChefColor; onChange: (look: ChefLook) => void }) {
  const index = Math.max(0, CHEF_SKIN_IDS.indexOf(look.skin));
  const n = CHEF_SKIN_IDS.length;
  /** Live drag distance in cards; read by the 3D strip every frame without re-rendering. */
  const drag = useRef(0);
  const start = useRef<{ x: number; id: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const go = (step: number): void => {
    const skin = CHEF_SKIN_IDS[(index + step + n) % n]!;
    // A new skin starts in its own signature hat colour, so every skin is seen at its best first.
    onChange({ skin, hat: CHEF_SKINS[skin].defaultHat });
  };

  const down = (e: PointerEvent<HTMLDivElement>): void => {
    start.current = { x: e.clientX, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    if (!start.current) return;
    const card = (box.current?.clientWidth ?? 300) / 2.4;
    drag.current = Math.max(-1, Math.min(1, (e.clientX - start.current.x) / card));
  };
  const up = (e: PointerEvent<HTMLDivElement>): void => {
    const s = start.current;
    start.current = null;
    drag.current = 0;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1);
    else {
      // A tap on the left or right third steps that way; the middle is the chef itself.
      const rect = e.currentTarget.getBoundingClientRect();
      const at = (e.clientX - rect.left) / rect.width;
      if (at < 0.25) go(-1);
      else if (at > 0.75) go(1);
    }
  };
  const cancel = (): void => {
    start.current = null;
    drag.current = 0;
  };
  const key = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    }
  };

  return (
    <div role="group" aria-roledescription="carousel" aria-label="Chef" tabIndex={0} onKeyDown={key} className="flex flex-col items-center gap-3 outline-none focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-navy">
      <div className="flex w-full items-center gap-1">
        <IconButton icon="back" tone="navy" diameter={52} aria-label="Previous chef" onClick={() => go(-1)} />
        <div
          ref={box}
          className="relative h-56 min-w-0 flex-1 cursor-grab touch-pan-y select-none active:cursor-grabbing"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          aria-live="polite"
          aria-label={CHEF_SKINS[look.skin].name}
        >
          <Suspense fallback={<Icon name="chefHat" className="absolute inset-0 m-auto size-16 text-navy/30" />}>
            <SkinPreview index={index} look={look} seat={seat} drag={drag} />
          </Suspense>
        </div>
        <IconButton icon="next" tone="navy" diameter={52} aria-label="Next chef" onClick={() => go(1)} />
      </div>

      {/* Position strip: the current skin is a long bar, so the position is a shape and not only a colour. */}
      <div className="flex items-center gap-1.5" aria-hidden>
        {CHEF_SKIN_IDS.map((id, i) => (
          <span key={id} className={`h-2 rounded-full bg-navy transition-[width,opacity] ${i === index ? 'w-7' : 'w-2 opacity-30'}`} />
        ))}
      </div>
      <p className="m-0 text-sm font-black uppercase tracking-wide text-navy/70">{CHEF_SKINS[look.skin].name}</p>

      <div className="grid grid-cols-4 gap-x-3 gap-y-2" role="group" aria-label="Hat color">
        {HAT_COLORS.map((c) => {
          const on = look.hat === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-label={c.id}
              aria-pressed={on}
              onClick={() => onChange({ skin: look.skin, hat: c.id })}
              className={`press grid size-12 place-items-center rounded-full border-[3px] transition-transform ${on ? 'scale-110 border-navy' : 'border-navy/25'}`}
              style={{ background: c.hex, color: inkOn(c.hex) }}
            >
              {on && <Icon name="check" className="size-6" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
