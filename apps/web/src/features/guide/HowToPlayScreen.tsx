import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Badge, Icon, PageShell } from '../../components';
import { GUIDE_SECTIONS } from '../../content/guide';
import type { GuideId, GuideSection } from '../../content/guide';
import { prefersReducedMotion } from '../../services/motionPref';
import { BurnDiagram, CookDiagram, DashDiagram, HoldDiagram, OneHatchDiagram, PauseDiagram, PlateRefuseDiagram, ServeDiagram, StarsDiagram, StreakDiagram, TapDiagram, TicketsDiagram, TogetherDiagram } from './diagrams';

// The 3D kitchen models come from the tutorial's picture maker (three.js): only fetched on arrival.
const StationShowcase = lazy(() => import('./StationShowcase'));

/**
 * The sticky step indicator under the header: one round chip per section, the current one grown
 * to show its name. A chip scrolls the page to its section. Position and name, never colour
 * alone, tell which step is current.
 * @param props.active - the section in view
 * @param props.onPick - jump to a section
 */
function StepNav({ active, onPick }: { active: GuideId; onPick: (id: GuideId) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the current chip in view in the (horizontally scrolling) strip on a phone. Only the strip moves.
    const chip = row.current?.querySelector<HTMLElement>('[aria-current="step"]');
    const strip = row.current;
    if (!chip || !strip) return;
    strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.clientWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [active]);
  return (
    <nav aria-label="Steps" className="mx-auto w-full max-w-4xl">
      <div ref={row} className="flex gap-2 overflow-x-auto px-4 pb-3 pt-0.5 [scrollbar-width:none]" style={{ paddingLeft: 'max(16px, env(safe-area-inset-left))', paddingRight: 'max(16px, env(safe-area-inset-right))' }}>
        {GUIDE_SECTIONS.map((s, i) => {
          const on = s.id === active;
          return (
            <button
              key={s.id}
              type="button"
              aria-label={`${i + 1}. ${s.title}`}
              aria-current={on ? 'step' : undefined}
              onClick={() => onPick(s.id)}
              className={`flex h-11 shrink-0 select-none items-center gap-1.5 rounded-full px-3 text-note font-black uppercase tracking-wide ${on ? 'bg-coral text-navy-deep' : 'bg-stucco/15 text-stucco'}`}
            >
              <Icon name={s.icon} className="size-6" />
              {on && <span>{s.title}</span>}
              {!on && <span className="tabular text-[0.95rem] opacity-80">{i + 1}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * One section of the guide: a header with its icon and number, the picture(s), and a few short lines.
 * @param props.section - content
 * @param props.index - position, shown as the step number
 * @param props.children - the pictures
 */
function Section({ section, index, children }: { section: GuideSection; index: number; children: ReactNode }) {
  return (
    <section id={`guide-${section.id}`} data-guide={section.id} aria-labelledby={`guide-h-${section.id}`} className="scroll-mt-40 rounded-[14px] rounded-tr-[64px] bg-stucco p-5 text-navy shadow-[0_24px_40px_-16px_rgb(17_26_51/0.7)]">
      <h2 id={`guide-h-${section.id}`} className="m-0 mb-4 flex items-center gap-3 text-title font-black uppercase tracking-wide">
        <Badge icon={section.icon} tone="coral" />
        <span className="tabular text-sea">{index + 1}</span>
        {section.title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
      {section.lines.length > 0 && (
        <ul className="m-0 mt-4 flex list-none flex-col gap-1.5 p-0">
          {section.lines.map((line) => (
            <li key={line} className="flex items-start gap-2 text-[1.25rem] leading-snug">
              <Icon name="chevron" className="mt-1 size-4 shrink-0 text-coral" />
              {line}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A diagram with a one-line caption under it. */
function Captioned({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="m-0 flex flex-col gap-2">
      {children}
      <figcaption className="text-center text-label font-black uppercase tracking-wide text-sea">{caption}</figcaption>
    </figure>
  );
}

/**
 * How to play: a scrolling, picture-led guide with a sticky step indicator. Gestures are drawn as
 * diagrams, the kitchen's stations and ingredients appear as 3D models, and every line is a few
 * words. Text lives in content/guide.ts. Three.js is fetched only when the Kitchen section mounts.
 * @param props.onBack - return to where the player came from (Settings, or the pause menu)
 */
export function HowToPlayScreen({ onBack }: { onBack: () => void }) {
  const [active, setActive] = useState<GuideId>('move');

  useEffect(() => {
    // The section crossing a band near the top of the window is the "current" one.
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set((e.target as HTMLElement).dataset.guide ?? '', e.isIntersecting);
        const first = GUIDE_SECTIONS.find((s) => seen.get(s.id));
        if (first) setActive(first.id);
      },
      { rootMargin: '-25% 0px -60% 0px' },
    );
    document.querySelectorAll('[data-guide]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const jump = (id: GuideId): void => {
    document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    setActive(id);
  };

  const body = (s: GuideSection): ReactNode => {
    switch (s.id) {
      case 'move':
        return (
          <div className="grid gap-4 md:grid-cols-3">
            <Captioned caption="Tap">
              <TapDiagram />
            </Captioned>
            <Captioned caption="Double-tap">
              <DashDiagram />
            </Captioned>
            <Captioned caption="Hold">
              <HoldDiagram />
            </Captioned>
          </div>
        );
      case 'cook':
        return <CookDiagram />;
      case 'serve':
        return (
          <>
            <ServeDiagram />
            <div className="grid gap-4 md:grid-cols-2">
              <Captioned caption="One hatch">
                <OneHatchDiagram />
              </Captioned>
              <Captioned caption="No extras">
                <PlateRefuseDiagram />
              </Captioned>
            </div>
          </>
        );
      case 'tickets':
        return <TicketsDiagram />;
      case 'streak':
        return <StreakDiagram />;
      case 'stars':
        return <StarsDiagram />;
      case 'burn':
        return <BurnDiagram />;
      case 'stations':
        return (
          <Suspense fallback={<div className="grid h-40 place-items-center" role="status" aria-label="Loading"><div className="size-10 animate-spin rounded-full border-4 border-navy/20 border-t-coral motion-reduce:animate-none" /></div>}>
            <StationShowcase />
          </Suspense>
        );
      case 'together':
        return (
          <>
            <TogetherDiagram />
            <Captioned caption="Host pauses">
              <PauseDiagram />
            </Captioned>
          </>
        );
    }
  };

  return (
    <PageShell title="How to play" icon="book" onBack={onBack} wide sub={<StepNav active={active} onPick={jump} />}>
      <div className="flex flex-col gap-6">
        {GUIDE_SECTIONS.map((s, i) => (
          <Section key={s.id} section={s} index={i}>
            {body(s)}
          </Section>
        ))}
      </div>
    </PageShell>
  );
}
