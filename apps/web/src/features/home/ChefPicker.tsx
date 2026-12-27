import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { CHEF_SKINS, CHEF_SKIN_IDS, HAT_COLORS } from '@loco/shared';
import type { ChefLook } from '@loco/shared';
import { Icon, IconButton } from '../../components';

/** How long after opening the picker ignores touches, in ms. */
const ARM_MS = 400;

/** Horizontal drag, in px, that counts as a swipe. */
const SWIPE_PX = 40;

/**
 * Black or white tick for a swatch, whichever reads on it.
 * @param hex - swatch colour
 * @returns a CSS colour
 */
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 153 ? '#111A33' : '#FFFFFF';
}

/**
 * The chef picker shown while the camera is zoomed in on the truck's chef. It draws no 3D itself:
 * the chef in the truck changes live. Swipe anywhere (or the arrows, or the arrow keys) cycles
 * skins, the swatches paint the hat, Done or Escape goes back. Every change goes to the owner,
 * which saves it, so the choice is what solo and co-op use. No skin is locked today, so there is
 * no lock state to show.
 * @param props.look - current skin and hat colour
 * @param props.onChange - called with the new look on every change
 * @param props.onClose - leave the picker (camera returns to the menu)
 */
export function ChefPicker({ look, onChange, onClose }: { look: ChefLook; onChange: (look: ChefLook) => void; onClose: () => void }) {
  const index = Math.max(0, CHEF_SKIN_IDS.indexOf(look.skin));
  const n = CHEF_SKIN_IDS.length;
  const start = useRef<number | null>(null);
  // The tap that opened the picker must not also press a button that appears under the finger.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setArmed(true), ARM_MS);
    return () => window.clearTimeout(id);
  }, []);
  /** Step to the previous (-1) or next (+1) skin. */
  const step = (by: number): void => {
    const skin = CHEF_SKIN_IDS[(index + by + n) % n]!;
    // Each skin starts in its own signature hat colour, so it is seen at its best first.
    onChange({ skin, hat: CHEF_SKINS[skin].defaultHat });
  };
  // Kept in a ref so the key listener below is attached once but always steps from the latest look.
  const go = useRef(step);
  go.current = step;

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft') go.current(-1);
      else if (e.key === 'ArrowRight') go.current(1);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const down = (e: PointerEvent<HTMLDivElement>): void => {
    start.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const up = (e: PointerEvent<HTMLDivElement>): void => {
    const x0 = start.current;
    start.current = null;
    if (x0 === null) return;
    const dx = e.clientX - x0;
    if (Math.abs(dx) >= SWIPE_PX) go.current(dx < 0 ? 1 : -1);
  };

  return (
    <div className={`absolute inset-0 z-20 flex flex-col text-navy ${armed ? '' : 'pointer-events-none'}`} role="group" aria-roledescription="carousel" aria-label="Chef">
      {/* The swipe layer covers the screen, so the chef can be flicked anywhere. */}
      <div className="absolute inset-0 cursor-grab touch-pan-y select-none" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (start.current = null)} />
      <div className="pointer-events-none relative flex items-start px-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}>
        <IconButton icon="back" tone="navy" diameter={52} aria-label="Back" className="pointer-events-auto" onClick={onClose} />
      </div>
      <div className="pointer-events-none relative mt-auto flex flex-col items-center gap-3 px-4" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        <div className="pointer-events-auto flex items-center gap-3">
          <IconButton icon="back" tone="navy" diameter={56} aria-label="Previous chef" onClick={() => go.current(-1)} />
          <div className="grid min-w-28 justify-items-center gap-1.5 rounded-2xl bg-stucco/90 px-4 py-2" aria-live="polite">
            <p className="m-0 text-base font-black uppercase tracking-wide">{CHEF_SKINS[look.skin].name}</p>
            <div className="flex items-center gap-1.5" aria-hidden>
              {CHEF_SKIN_IDS.map((id, i) => (
                <span key={id} className={`h-2 rounded-full bg-navy transition-[width,opacity] ${i === index ? 'w-6' : 'w-2 opacity-30'}`} />
              ))}
            </div>
          </div>
          <IconButton icon="next" tone="navy" diameter={56} aria-label="Next chef" onClick={() => go.current(1)} />
        </div>
        <div className="pointer-events-auto grid grid-cols-4 gap-x-3 gap-y-2 rounded-2xl bg-stucco/90 p-3" role="group" aria-label="Hat color">
          {HAT_COLORS.map((c) => {
            const on = look.hat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-label={c.id}
                aria-pressed={on}
                onClick={() => onChange({ skin: look.skin, hat: c.id })}
                className={`press grid size-11 place-items-center rounded-full border-[3px] transition-transform ${on ? 'scale-110 border-navy' : 'border-navy/25'}`}
                style={{ background: c.hex, color: inkOn(c.hex) }}
              >
                {on && <Icon name="check" className="size-5" />}
              </button>
            );
          })}
        </div>
        <div className="pointer-events-auto">
          <IconButton icon="check" tone="primary" diameter={64} aria-label="Done" onClick={onClose} />
        </div>
      </div>
    </div>
  );
}
