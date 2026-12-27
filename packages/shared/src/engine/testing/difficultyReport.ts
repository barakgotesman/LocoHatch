import { DIFFICULTY_BOT_SEEDS } from '../../content/difficulty.js';
import { LEVEL_LIST } from '../../content/levels.js';
import { DIFFICULTY_FACTORS, levelDifficulty } from '../difficulty.js';
import type { DifficultyReport } from '../difficulty.js';
import { playLevel } from './bot.js';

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
  /** Worst bot score over the seeds divided by the three-star score: lower means harder in practice. */
  botShare: number;
  /** True for the level with the highest score so far. */
  hardest: boolean;
}

/**
 * Difficulty of every shipped level plus how much of the three-star score the scripted bot
 * reaches. The bot plays one dish at a time and never pipelines, so it is a floor for a human.
 * @returns rows in campaign order
 */
export function difficultyRows(): DifficultyRow[] {
  const rows = LEVEL_LIST.map((level) => {
    const report = levelDifficulty(level);
    const scores = DIFFICULTY_BOT_SEEDS.map((seed) => playLevel(level.id, seed).score);
    return { id: level.id, name: level.name, report, botShare: Math.min(...scores) / level.starScores[2], hardest: false };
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
  const head = ['lvl', 'total', ...DIFFICULTY_FACTORS, 'bot%', 'name'];
  const lines = [head.map((h) => h.padEnd(8)).join(' ')];
  for (const r of rows) {
    const cells = [
      r.id,
      r.report.total.toFixed(1),
      ...DIFFICULTY_FACTORS.map((f) => r.report.points[f].toFixed(1)),
      `${Math.round(r.botShare * 100)}`,
      `${r.name}${r.hardest ? '  <-- HARDEST' : ''}`,
    ];
    lines.push(cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(8))).join(' '));
  }
  return lines.join('\n');
}
