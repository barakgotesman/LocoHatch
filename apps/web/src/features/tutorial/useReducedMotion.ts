import { useReducedMotionPref } from '../../services/motionPref';

/**
 * Tracks the reduced-motion preference (the Reduce motion setting, else the OS), updating if it
 * changes mid-session.
 * @returns true when animations should be replaced by static illustrations
 */
export function useReducedMotion(): boolean {
  return useReducedMotionPref();
}
