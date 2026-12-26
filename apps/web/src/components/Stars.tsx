import { STAR_PATH } from './Icon';

/**
 * Row of star slots. Earned stars are solid yellow with an ink outline; empty slots are a hollow
 * dashed outline, so the count reads by shape and not only by colour.
 * @param props.earned - stars earned
 * @param props.max - number of slots (default 3)
 * @param props.size - star size in px
 * @param props.land - stamp earned stars in one by one (results screen)
 * @param props.delayMs - when `land`, wait this long before the first star
 * @param props.stepMs - when `land`, gap between stars
 * @param props.arc - lift the middle star, like a podium (results screen)
 */
export function Stars({
  earned,
  max = 3,
  size = 32,
  land = false,
  delayMs = 0,
  stepMs = 380,
  arc = false,
}: {
  earned: number;
  max?: number;
  size?: number;
  land?: boolean;
  delayMs?: number;
  stepMs?: number;
  arc?: boolean;
}) {
  return (
    <div className="flex items-end gap-[0.15em]" role="img" aria-label={`${earned} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => {
        const on = i < earned;
        const lifted = arc && max === 3 && i === 1;
        return (
          <svg
            key={i}
            viewBox="0 0 32 32"
            width={lifted ? size * 1.2 : size}
            height={lifted ? size * 1.2 : size}
            className={`${on && land ? 'animate-stamp' : ''} ${lifted ? '-translate-y-[18%]' : ''} overflow-visible`}
            style={on && land ? { animationDelay: `${delayMs + i * stepMs}ms` } : undefined}
            aria-hidden
          >
            {on ? (
              <>
                {/* Solid ink copy offset down: the star's own toy edge. */}
                <path d={STAR_PATH} transform="translate(0 2.2)" fill="#1b1433" stroke="#1b1433" strokeWidth="3.5" strokeLinejoin="round" />
                <path d={STAR_PATH} fill="#ffc857" stroke="#1b1433" strokeWidth="2.6" strokeLinejoin="round" />
                <path d="M12.5 12.6 16 6.4l1.6 3.4" fill="none" stroke="#fff6d6" strokeWidth="2" strokeLinecap="round" />
              </>
            ) : (
              <path d={STAR_PATH} fill="rgb(255 255 255 / 0.08)" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2.4" strokeDasharray="3.2 2.6" strokeLinejoin="round" />
            )}
          </svg>
        );
      })}
    </div>
  );
}
