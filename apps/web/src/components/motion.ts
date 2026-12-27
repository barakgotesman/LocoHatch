/**
 * All DOM UI animation goes through here. GSAP is fetched with a dynamic import, so it costs
 * nothing on the first paint of the home screen; until it has arrived (and always under
 * prefers-reduced-motion) every element simply sits in its final state. Animation is
 * presentation only: nothing here may decide or delay anything in the game.
 */
import { useLayoutEffect } from 'react';
import type { DependencyList, RefObject } from 'react';
import type { gsap as GsapInstance } from 'gsap';

export type Gsap = typeof GsapInstance;

const MOTION_OK = '(prefers-reduced-motion: no-preference)';

let lib: Gsap | null = null;
let pending: Promise<Gsap> | null = null;

/**
 * Fetch GSAP once and wire the press feedback for every button.
 * @returns the library
 */
export function loadMotion(): Promise<Gsap> {
  pending ??= import('gsap').then((m) => {
    lib = m.gsap;
    // Entrances target elements that may legitimately not exist (earned stars when there are none,
    // a result badge that is not shown); GSAP would log "target not found" for each of them.
    lib.config({ nullTargetWarn: false });
    installPressMotion(lib);
    return lib;
  });
  return pending;
}

/**
 * The library, but only when it is loaded and the player accepts motion. Callers that must hold
 * something on screen for an exit animation use this to know whether one will happen.
 * @returns GSAP, or null when nothing should move
 */
export function motion(): Gsap | null {
  return lib && window.matchMedia(MOTION_OK).matches ? lib : null;
}

/**
 * Every button squashes a little under the finger and springs back. One delegated listener, so
 * components need no per-button code.
 * @param gsap - loaded library
 */
function installPressMotion(gsap: Gsap): void {
  document.addEventListener('pointerdown', (e) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('button:not(:disabled)') : null;
    if (!target || !window.matchMedia(MOTION_OK).matches) return;
    gsap.to(target, { scale: 0.93, duration: 0.08, ease: 'power2.out', overwrite: 'auto' });
    const release = (): void => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      gsap.to(target, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' });
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  });
}

/**
 * Run GSAP animations on an element, inside gsap.matchMedia so they exist only when motion is
 * allowed, and revert them (styles included) on unmount or when `deps` change.
 * @param scope - root element; selector strings in `setup` are limited to it
 * @param setup - creates the tweens
 * @param deps - re-run when these change
 * @param options.late - also run if GSAP arrives after mount. For loops; leave off for entrances,
 *   which would make an already visible element vanish and come back.
 */
export function useMotion(
  scope: RefObject<Element | null>,
  setup: (gsap: Gsap, root: Element) => void,
  deps: DependencyList = [],
  { late = false }: { late?: boolean } = {},
): void {
  useLayoutEffect(() => {
    const root = scope.current;
    if (!root) return;
    let cancelled = false;
    let media: ReturnType<Gsap['matchMedia']> | null = null;
    const run = (gsap: Gsap): void => {
      if (cancelled) return;
      media = gsap.matchMedia();
      media.add(MOTION_OK, () => setup(gsap, root), root);
    };
    if (lib) run(lib);
    else if (late) void loadMotion().then(run);
    return () => {
      cancelled = true;
      media?.revert();
    };
    // The caller owns the dependency list; `setup` is intentionally not part of it.
  }, deps);
}
