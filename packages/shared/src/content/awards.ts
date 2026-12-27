/**
 * End-of-level awards as data. The engine counts small per-chef tallies (`ChefStats`); this table
 * says which tally earns which award and how clearly a chef must lead. Nothing here reads a level
 * number or a skin. Awards are celebratory: there is deliberately no "least" or "worst" award.
 */

/** Tallies an award may be based on. Mirrors the numeric keys of the engine's ChefStats. */
export type AwardStat = 'chops' | 'plated' | 'served' | 'perfect' | 'passed' | 'burntTrashed' | 'fires';

/** Icon ids; the web app draws them (features/play/awardIcons.tsx). Never colour alone. */
export type AwardIcon = 'knife' | 'handoff' | 'sparkle' | 'plate' | 'bell' | 'broom' | 'flame';

/** One award definition. */
export interface AwardDef {
  id: string;
  /** Short English name, for screen readers and the small caption. Resolved by the UI like skin names. */
  name: string;
  icon: AwardIcon;
  /** Tally the award ranks chefs by. A stat absent from the state (e.g. fires before fire exists) never awards. */
  stat: AwardStat;
  /** The winner needs at least this much of the stat. */
  min: number;
  /**
   * How far ahead of the runner-up the winner must be. 1 means strictly greater, so a tie for the
   * lead gives nobody the award (ties are skipped, never shared).
   */
  lead: number;
  /**
   * True when the award only makes sense between chefs and needs 2 or more players. Awards with
   * `needsTeam: false` also appear in solo as personal highlights, given when the stat reaches
   * `min` (no comparison is possible alone).
   */
  needsTeam: boolean;
}

/** What the results data carries: which award, which seat won it. Small and wire-friendly. */
export interface AwardResult {
  id: string;
  seat: number;
}

/** Most awards one chef can take home, so one strong player does not collect the whole board. */
export const MAX_AWARDS_PER_CHEF = 2;

/** Most highlights shown to a solo player. */
export const MAX_SOLO_HIGHLIGHTS = 2;

/**
 * Awards in priority order: earlier ones are decided first, and a chef at the per-chef cap skips
 * later ones (the award is then not given at all, never handed to the runner-up).
 */
export const AWARDS: readonly AwardDef[] = [
  { id: 'fireHero', name: 'Fire hero', icon: 'flame', stat: 'fires', min: 1, lead: 1, needsTeam: false },
  { id: 'bestPass', name: 'Best pass', icon: 'handoff', stat: 'passed', min: 2, lead: 1, needsTeam: true },
  { id: 'fastChopper', name: 'Fastest chopper', icon: 'knife', stat: 'chops', min: 3, lead: 1, needsTeam: false },
  { id: 'goldenTouch', name: 'Golden touch', icon: 'sparkle', stat: 'perfect', min: 2, lead: 1, needsTeam: false },
  { id: 'platePro', name: 'Plate pro', icon: 'plate', stat: 'plated', min: 4, lead: 1, needsTeam: true },
  { id: 'hatchHero', name: 'Hatch hero', icon: 'bell', stat: 'served', min: 3, lead: 1, needsTeam: true },
  { id: 'cleanUp', name: 'Clean-up crew', icon: 'broom', stat: 'burntTrashed', min: 1, lead: 1, needsTeam: true },
];
