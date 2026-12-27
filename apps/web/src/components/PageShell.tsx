import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { useMotion } from './motion';

/**
 * Frame for the informative screens (Settings, How to play, Terms, Privacy): a navy page with a
 * sticky header (back button, awning-style title, optional strip under it) over a scrolling reading
 * column. The column is centred and capped in width, so a wide desktop window gets a readable
 * page rather than a stretched phone. Escape goes back, and focus lands on the back button so a
 * keyboard user can leave at once.
 * @param props.title - page title (short; also the heading for screen readers)
 * @param props.icon - glyph beside the title
 * @param props.onBack - go back to where the player came from
 * @param props.sub - optional sticky strip under the header (for example a step indicator)
 * @param props.wide - allow a wider column (the guide's diagrams) than the reading default
 * @param props.escapeBack - set false while a dialog of the page is open, so Escape closes only that
 * @param props.children - the page body
 */
export function PageShell({
  title,
  icon,
  onBack,
  sub,
  wide = false,
  escapeBack = true,
  children,
}: {
  title: string;
  icon: IconName;
  onBack: () => void;
  sub?: ReactNode;
  wide?: boolean;
  escapeBack?: boolean;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!escapeBack) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, escapeBack]);

  useMotion(root, (gsap) => {
    gsap.from(body.current, { y: 28, opacity: 0, duration: 0.5, ease: 'expo.out' });
  });

  const width = wide ? 'max-w-4xl' : 'max-w-2xl';
  const gutter = {
    paddingLeft: 'max(16px, env(safe-area-inset-left))',
    paddingRight: 'max(16px, env(safe-area-inset-right))',
  };
  return (
    <div ref={root} className="h-full overflow-y-auto overscroll-contain bg-navy text-stucco" style={{ scrollbarWidth: 'thin' }}>
      <header className="sticky top-0 z-10 bg-navy" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className={`mx-auto flex w-full items-center gap-3 py-3 ${width}`} style={gutter}>
          <button
            ref={back}
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="press porthole grid size-[52px] shrink-0 select-none place-items-center [--face:var(--color-stucco)] [--label:var(--color-navy)]"
          >
            <Icon name="back" className="size-[46%]" />
          </button>
          <h1 className="m-0 flex min-w-0 items-center gap-2.5 text-title font-black uppercase tracking-wide">
            <Icon name={icon} className="size-9 shrink-0 text-coral" />
            <span className="truncate">{title}</span>
          </h1>
        </div>
        {sub}
        <div className="awning [--stripe:var(--color-coral)]" aria-hidden />
      </header>
      <main ref={body} className={`mx-auto w-full pt-5 ${width}`} style={{ ...gutter, paddingBottom: 'max(40px, env(safe-area-inset-bottom))' }}>
        {children}
      </main>
    </div>
  );
}

/**
 * A small round icon used as the leading mark of a settings row or guide step.
 * @param props.icon - glyph
 * @param props.tone - disc colour
 */
export function Badge({ icon, tone = 'sea' }: { icon: IconName; tone?: 'sea' | 'coral' | 'navy' }) {
  const face = { sea: 'bg-sea text-stucco', coral: 'bg-coral text-navy-deep', navy: 'bg-navy text-stucco' }[tone];
  return (
    <span className={`grid size-11 shrink-0 place-items-center rounded-full ${face}`} aria-hidden>
      <Icon name={icon} className="size-6" />
    </span>
  );
}
