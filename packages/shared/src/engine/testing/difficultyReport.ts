import { DIFFICULTY_BOT_SEEDS } from '../../content/difficulty.js';
import { LEVEL_LIST } from '../../content/levels.js';
import { DIFFICULTY_FACTORS, levelDifficulty } from '../difficulty.js';
import type { DifficultyReport } from '../difficulty.js';
import { playLevel } from './bot.js';
import { playLevelPipelined } from './pipelineBot.js';

/** The test runner's console; this package has no DOM or Node typings, so the one call it needs is declared here. */
declare const console: { log(message: string): void };

/**
 * Print a line in the test output (used by `npm run difficulty`).
 * @param text - what to print
 */
export function printText(text: string): void {
  console.log(text);
}

/** One row of the difficulty table. */
export interface DifficultyRow {
  id: string;
  name: string;
  report: DifficultyReport;
  /** Worst PIPELINED bot score over the seeds divided by the three-star score: lower means harder in practice. */
  botShare: number;
  /** Worst ONE-DISH (floor) bot score over the seeds divided by the three-star score. */
  floorShare: number;
  /** Worst one-dish bot score divided by the one-star score: at least 1 means a beginner can pass. */
  floorOneStar: number;
  /** True for the level with the highest score so far. */
  hardest: boolean;
}

/**
 * Difficulty of every shipped level plus how much of the three-star score the two scripted bots
 * reach. The pipelined bot keeps several dishes in flight like a good human; the one-dish bot
 * never overlaps anything, so it is a floor for a human.
 * @returns rows in campaign order
 */
export function difficultyRows(): DifficultyRow[] {
  const rows = LEVEL_LIST.map((level) => {
    const report = levelDifficulty(level);
    const piped = Math.min(...DIFFICULTY_BOT_SEEDS.map((seed) => playLevelPipelined(level.id, seed).score));
    const floor = Math.min(...DIFFICULTY_BOT_SEEDS.map((seed) => playLevel(level.id, seed).score));
    return {
      id: level.id,
      name: level.name,
      report,
      botShare: piped / level.starScores[2],
      floorShare: floor / level.starScores[2],
      floorOneStar: floor / level.starScores[0],
      hardest: false,
    };
  });
  const top = rows.reduce((best, r) => (r.report.total > best.report.total ? r : best), rows[0]!);
  top.hardest = true;
  return rows;
}

/**
 * The table as text, for `npm run difficulty` and for pasting into a design review.
 * @param rows - rows from difficultyRows
 * @returns lines of text
 */
export function formatDifficultyTable(rows: readonly DifficultyRow[]): string {
  const head = ['lvl', 'total', ...DIFFICULTY_FACTORS, 'pipe%', 'floor%', 'name'];
  const lines = [head.map((h) => h.padEnd(8)).join(' ')];
  for (const r of rows) {
    const cells = [
      r.id,
      r.report.total.toFixed(1),
      ...DIFFICULTY_FACTORS.map((f) => r.report.points[f].toFixed(1)),
      `${Math.round(r.botShare * 100)}`,
      `${Math.round(r.floorShare * 100)}`,
      `${r.name}${r.hardest ? '  <-- HARDEST' : ''}`,
    ];
    lines.push(cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(8))).join(' '));
  }
  return lines.join('\n');
}
