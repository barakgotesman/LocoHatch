import { useReducedMotionPref } from '../services/motionPref';

/**
 * Whether motion should be reduced: the player's Reduce motion setting, or the OS preference when
 * it is left on "system". Idle animations (bobbing, pulsing, steam) must hold still or simplify
 * when this is true. The decision lives in services/motionPref.ts so DOM and 3D agree.
 * @returns true when reduced motion applies; updates live if either source changes
 */
export function usePrefersReducedMotion(): boolean {
  return useReducedMotionPref();
}
