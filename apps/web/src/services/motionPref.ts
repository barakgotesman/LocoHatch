/**
 * One source of truth for "should things move?". It combines the player's own choice (Settings)
 * with the operating system's reduced-motion preference, and every animation in the app (GSAP
 * in the DOM, frame loops in Three.js, tutorial clips) asks here instead of reading matchMedia.
 */
import { useSyncExternalStore } from 'react';
import type { MotionChoice } from '../storage/settingsModel';

const QUERY = '(prefers-reduced-motion: reduce)';

let choice: MotionChoice = 'system';
const listeners = new Set<() => void>();

/**
 * Whether the OS asks for less motion.
 * @returns true when the system preference is "reduce"
 */
function systemReduces(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(QUERY).matches;
}

/**
 * Pure decision: the player's choice wins; "system" defers to the OS.
 * @param pick - the setting
 * @param system - the OS preference
 * @returns true when motion should be reduced
 */
export function resolveReducedMotion(pick: MotionChoice, system: boolean): boolean {
  if (pick === 'on') return true;
  if (pick === 'off') return false;
  return system;
}

/**
 * Whether motion should be reduced right now.
 * @returns true to hold still or simplify
 */
export function prefersReducedMotion(): boolean {
  return resolveReducedMotion(choice, systemReduces());
}

/**
 * Apply the player's choice. Also tags the page so the CSS fallback in index.css follows it:
 * `data-motion="reduce"` forces stillness, `data-motion="full"` overrides an OS "reduce".
 * @param next - system, on (always reduce) or off (never reduce)
 */
export function setMotionChoice(next: MotionChoice): void {
  choice = next;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (next === 'on') root.dataset.motion = 'reduce';
    else if (next === 'off') root.dataset.motion = 'full';
    else delete root.dataset.motion;
  }
  for (const fn of listeners) fn();
}

/**
 * Subscribe to changes of the answer (a settings change or the OS flipping its preference).
 * @param fn - called on any change
 * @returns unsubscribe
 */
function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined;
  mq?.addEventListener('change', fn);
  return () => {
    listeners.delete(fn);
    mq?.removeEventListener('change', fn);
  };
}

/**
 * React hook for the combined preference; re-renders when it changes.
 * @returns true when animations should hold still or simplify
 */
export function useReducedMotionPref(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}
