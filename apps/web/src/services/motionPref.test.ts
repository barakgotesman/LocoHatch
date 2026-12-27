import { describe, expect, it } from 'vitest';
import { resolveReducedMotion } from './motionPref';

describe('resolveReducedMotion', () => {
  it('lets the player override the system either way', () => {
    expect(resolveReducedMotion('on', false)).toBe(true);
    expect(resolveReducedMotion('off', true)).toBe(false);
  });

  it('follows the system when set to system', () => {
    expect(resolveReducedMotion('system', true)).toBe(true);
    expect(resolveReducedMotion('system', false)).toBe(false);
  });
});
