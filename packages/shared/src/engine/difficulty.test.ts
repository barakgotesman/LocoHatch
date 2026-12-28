import { describe, expect, it } from 'vitest';
import { DIFFICULTY_TOLERANCE } from '../content/difficulty.js';
import { LEVEL_LIST } from '../content/levels.js';
import { dishSteps, itemSteps, levelDifficulty } from './difficulty.js';
import { difficultyRows, formatDifficultyTable, printText } from './testing/difficultyReport.js';

describe('step counting', () => {
  it('counts a plain item as one tap and each preparation step as one more', () => {
    expect(itemSteps('bun')).toBe(1);
    expect(itemSteps('patty')).toBe(2);
    expect(itemSteps('lettuce')).toBe(2);
  });

  it('counts a machine-made item as its inputs plus one tap to collect', () => {
    // cup (1) + lemon (fetch + chop = 2) + collect (1)
    expect(itemSteps('lemonade')).toBe(4);
  });

  it('adds the plate and the hatch to every dish', () => {
    expect(dishSteps('burger')).toBe(1 + 2 + 2);
    expect(dishSteps('burgerAndLemonade')).toBe(1 + 2 + 4 + 2);
  });
});

describe('levelDifficulty', () => {
  it('is deterministic and its parts add up to the total', () => {
    for (const level of LEVEL_LIST) {
      const a = levelDifficulty(level);
      expect(levelDifficulty(level)).toEqual(a);
      expect(Object.values(a.points).reduce((x, y) => x + y, 0)).toBeCloseTo(a.total, 9);
    }
  });

  it('rises when a level adds a twist system, and only when it does', () => {
    const base = LEVEL_LIST[3]!;
    expect(levelDifficulty({ ...base, twists: [] }).total).toBe(levelDifficulty(base).total);
    expect(levelDifficulty({ ...base, twists: ['fire'] }).total).toBeGreaterThan(levelDifficulty(base).total);
  });

  it('rises with faster orders and shorter patience', () => {
    const base = LEVEL_LIST[3]!;
    const rushed = { ...base, spawnIntervalSec: base.spawnIntervalSec / 2 };
    const edgy = { ...base, patienceSec: base.patienceSec / 2 };
    expect(levelDifficulty(rushed).total).toBeGreaterThan(levelDifficulty(base).total);
    expect(levelDifficulty(edgy).total).toBeGreaterThan(levelDifficulty(base).total);
  });
});

describe('campaign difficulty order', () => {
  const rows = difficultyRows();

  it('prints the difficulty table (npm run difficulty)', () => {
    printText(`\n${formatDifficultyTable(rows)}\n`);
    expect(rows.filter((r) => r.hardest)).toHaveLength(1);
  });

  it('never gets easier than the level before by more than the tolerance, unless it is a breather', () => {
    for (let i = 1; i < LEVEL_LIST.length; i++) {
      const prev = rows[i - 1]!;
      const here = rows[i]!;
      if (LEVEL_LIST[i]!.breather) continue;
      expect(
        here.report.total,
        `level ${here.id} (${here.report.total.toFixed(1)}) is easier than level ${prev.id} (${prev.report.total.toFixed(1)}); mark it breather: true or make it harder`,
      ).toBeGreaterThanOrEqual(prev.report.total * (1 - DIFFICULTY_TOLERANCE));
    }
  });

  it('the pipelined bot reaches every level three-star score, so each level is beatable', () => {
    for (const r of rows) expect(r.botShare, `level ${r.id}`).toBeGreaterThanOrEqual(1);
  });

  it('the one-dish floor bot reaches at least one star on every level, so a beginner can pass', () => {
    for (const r of rows) expect(r.floorOneStar, `level ${r.id}`).toBeGreaterThanOrEqual(1);
  });
});
