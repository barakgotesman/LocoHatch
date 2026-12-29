import { describe, expect, it } from 'vitest';
import { LEVEL_ORDER } from './levels.js';
import { currentLevel, hasStar, levelNumber, newlyUnlocked, unlockedLevels } from './progression.js';

const [L1, L2, L3] = LEVEL_ORDER as [string, string, string];

describe('progression', () => {
  it('opens only the first level for a new player, and the next once a star is earned', () => {
    expect([...unlockedLevels({})]).toEqual([L1]);
    expect(unlockedLevels({ [L1]: { stars: 1 } }).has(L2)).toBe(true);
    expect(unlockedLevels({ [L1]: { stars: 0 } }).has(L2)).toBe(false);
  });

  it('opens everything when asked (the dev switch)', () => {
    expect(unlockedLevels({}, true).size).toBe(LEVEL_ORDER.length);
  });

  it('parks the truck at the furthest open level without a star', () => {
    const results = { [L1]: { stars: 2 }, [L2]: { stars: 1 } };
    expect(currentLevel(results, unlockedLevels(results))).toBe(L3);
    expect(currentLevel({}, unlockedLevels({}))).toBe(L1);
  });

  it('numbers levels from 1 in campaign order and reports what a run unlocked', () => {
    expect(levelNumber(L1)).toBe(1);
    expect(levelNumber('nope')).toBe(0);
    expect(newlyUnlocked(unlockedLevels({}), unlockedLevels({ [L1]: { stars: 1 } }))).toBe(L2);
    expect(hasStar({ [L1]: { stars: 0 } }, L1)).toBe(false);
  });
});
