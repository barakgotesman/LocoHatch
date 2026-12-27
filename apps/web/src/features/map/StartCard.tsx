import { useRef } from 'react';
import type { ChefColor } from '@loco/shared';
import { Card, Icon, IconButton, Stars, useMotion } from '../../components';
import { ChefChip, CloseGlyph } from '../party/partyParts';
import { GlyphButton } from '../postcard/postcardParts';

/** How the card relates to an open party: the host starts for everybody, guests only look. */
export type StartParty = { role: 'host'; size: number } | { role: 'guest' };

/** What the card shows and does. */
export interface StartCardProps {
  /** Level number as shown. */
  level: number;
  /** Stars earned on it. */
  stars: number;
  /** Best score on it (0 when never finished). */
  best: number;
  /** Start the level. */
  onStart: () => void;
  /** Dismiss the card; the truck stays parked. */
  onClose: () => void;
  /** Make a postcard of this stop. Given only for a stop with at least one star. */
  onPostcard?: () => void;
  /**
   * Set while a party is open: the host's Play carries a party badge and starts the level for
   * everyone; a guest sees a read-only card, because the host decides.
   */
  party?: StartParty;
  /** Colours of the guests who suggested this level (shown as chef chips next to the plate). */
  suggestedBy?: readonly ChefColor[];
}

/**
 * The card for the level the truck is parked at: its number on a blue enamel house plate, the
 * stars and best score earned there, a big start button and a close button.
 * @param props - see StartCardProps
 */
export function StartCard({ level, stars, best, onStart, onClose, onPostcard, party, suggestedBy = [] }: StartCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  useMotion(ref, (gsap) => {
    gsap.from(ref.current, { yPercent: 120, duration: 0.55, ease: 'back.out(1.3)' });
    gsap.from('[data-plate]', { rotation: -18, scale: 0.6, duration: 0.5, ease: 'back.out(2.2)', delay: 0.15 });
  });
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
      <div ref={ref} className="pointer-events-auto relative w-full max-w-sm">
        <Card className="flex items-center gap-4 p-4">
          <div className="relative shrink-0">
            <div data-plate className="enamel grid size-[76px] place-items-center text-[3.25rem] font-black leading-none">
              {level}
            </div>
            {suggestedBy.length > 0 && (
              // Who asked for this level: their chef shapes, so it reads without colour.
              <div className="pointer-events-none absolute -bottom-3 left-1/2 flex -translate-x-1/2 gap-1" role="img" aria-label={`Suggested by ${suggestedBy.length}`}>
                {suggestedBy.map((c) => (
                  <ChefChip key={c} color={c} connected size="size-7" />
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <div role="img" aria-label={`${stars} of 3 stars`}>
              <Stars earned={stars} size={36} />
            </div>
            {best > 0 && (
              <div className="flex items-center gap-1.5 text-label font-black text-navy" aria-label={`Best score ${best}`}>
                <Icon name="crown" className="size-5 text-gold" />
                <span className="tabular-nums">{best}</span>
              </div>
            )}
          </div>
          <div className="relative ml-auto">
            {party?.role === 'guest' ? (
              // Not disabled-grey: the hourglass says "wait" even to a player who cannot see the colour change.
              <IconButton icon="hourglass" tone="navy" diameter={76} aria-label="Host decides" aria-disabled onClick={() => {}} />
            ) : (
              <IconButton icon="play" tone="primary" diameter={76} aria-label={party ? 'Start for the whole party' : 'Start level'} onClick={onStart} />
            )}
            {party?.role === 'host' && (
              <span className="tag pointer-events-none absolute -top-2 -right-2 flex min-h-8 items-center gap-1 px-2 text-label font-black" aria-hidden>
                <Icon name="together" className="size-5" />
                {party.size}
              </span>
            )}
            {party?.role === 'guest' && <Icon name="crown" className="pointer-events-none absolute -top-2 -right-1 size-6 text-gold" />}
          </div>
        </Card>
        {/* A 48 px hit area, hung on the card's top-left corner so it never covers the play button. */}
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="press absolute -top-5 -left-1 grid size-12 place-items-center rounded-full bg-stucco text-navy shadow-[0_2px_0_rgba(29,43,79,0.35)]"
        >
          <CloseGlyph className="size-5" />
        </button>
        {onPostcard && (
          // Next to Close, on the card's top edge, so it never covers the play button.
          <div className="absolute -top-5 left-14">
            <GlyphButton glyph="camera" tone="sea" diameter={48} aria-label="Postcard" onClick={onPostcard} />
          </div>
        )}
      </div>
    </div>
  );
}
