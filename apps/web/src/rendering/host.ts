import type { Command, GameEvent, GameState, LevelDef, SeatLook, Vec } from '@loco/shared';

/**
 * What the play screen, HUD and 3D scene need from a running game, whether the engine runs in
 * this browser (solo) or on the co-op server. Renderers depend on this, never on a concrete host.
 */
export interface GameHost {
  readonly level: LevelDef;
  /** Latest known engine state. */
  readonly state: GameState;
  countdownMs: number;
  /** Solo pauses the game; co-op only pauses this phone's input (the server keeps running). */
  paused: boolean;
  /** Co-op only: the host paused the shared game on the server. */
  readonly serverPaused?: boolean;
  /** Co-op only: called when the server pauses or resumes the shared game. */
  onServerPause?: (paused: boolean) => void;
  /** Co-op only: seats whose player has a lesson open (AFK bubble). Presentation only. */
  readonly afk?: ReadonlySet<number>;
  /** Co-op only: true while the server holds the start for players still reading the intro. */
  readonly holding?: boolean;
  /** Co-op only: called when the start hold ends (game:go). */
  onGo?: () => void;
  /** Called after every state change with the events that came with it. */
  onTick: (state: GameState, events: GameEvent[]) => void;
  /** Intents not yet handed to the engine or server. */
  readonly pendingCount: number;
  /** True while the player can act. */
  readonly running: boolean;
  /** Which chef this phone drives. */
  readonly seat: number;
  /** Cosmetic look of each chef by index (seat colour, skin, hat); missing means the default chef. */
  readonly looks?: readonly SeatLook[];
  send(command: Command): void;
  update(dtMs: number): void;
  chefPos(chefId: number): Vec;
}
