import { TICK_MS, createGame, step } from '@loco/shared';
import type { Command, GameEvent, GameState } from '@loco/shared';

/** Snapshots go out every this many ticks: 20 Hz engine, 10 Hz snapshots (spec 7). */
export const SNAPSHOT_EVERY_TICKS = 2;

/** Real-time countdown before the first tick, matching solo's 3-2-1. Phones show it from game:start. */
export const COUNTDOWN_MS = 3_000;

/** Longest real time caught up in one call, so a stalled event loop does not fast-forward the game. */
const MAX_CATCH_UP_MS = 250;

export interface SessionOutput {
  events: (tick: number, events: GameEvent[]) => void;
  snapshot: (tick: number, state: GameState) => void;
  end: (score: number, stars: number) => void;
  /** The intro hold is over (everyone closed it, or it timed out): the countdown starts. */
  go?: () => void;
}

/** Longest the server waits for players to close the intro tutorial before starting anyway. */
export const INTRO_HOLD_MS = 90_000;

/**
 * One running co-op level on the server, the authority. Same host contract as the browser:
 * accumulate real time, step the engine in fixed TICK_MS slices, never pass variable dt into rules.
 */
export class GameSession {
  state: GameState;
  private pending: Command[] = [];
  private acc = 0;
  private ended = false;
  /** Countdown still to run before the engine starts ticking. */
  countdownMs = COUNTDOWN_MS;
  /** Host pause: while true `advance` does nothing, so the tick accumulator, countdown and every timer in game state freeze. */
  paused = false;
  /** Real time left to wait for the intro tutorial; the countdown and engine do not run until it is over. 0 = no hold. */
  holdMs = 0;
  /** Seats that closed the intro during the hold. */
  readonly introDone = new Set<number>();
  /** Seats showing the AFK bubble (lesson open mid-match). Presentation only: never read by the engine. */
  readonly afk = new Set<number>();

  /**
   * @param levelId - level to play
   * @param seed - RNG seed (kept so the game can be replayed from the command log)
   * @param players - number of chefs
   * @param out - where ticks are reported
   */
  constructor(
    readonly levelId: string,
    readonly seed: number,
    players: number,
    private readonly out: SessionOutput,
  ) {
    this.state = createGame(levelId, seed, players);
  }

  /** @returns true once the level has finished */
  get finished(): boolean {
    return this.ended;
  }

  /** @returns true while the session waits for players to close the intro tutorial */
  get holding(): boolean {
    return this.holdMs > 0;
  }

  /** End the intro hold and let the countdown run. Safe to call when not holding. */
  release(): void {
    if (!this.holding) return;
    this.holdMs = 0;
    this.out.go?.();
  }

  /**
   * Queue a validated command for the next tick.
   * @param command - engine command with the chef already set by the server
   */
  push(command: Command): void {
    // Taps during the 3-2-1 are dropped, exactly as the solo host does.
    if (!this.ended && !this.paused && this.countdownMs <= 0) this.pending.push(command);
  }

  /**
   * Advance by real elapsed time.
   * @param dtMs - milliseconds since the last call
   * @param maxCatchUpMs - cap on real time caught up per call; only tests raise it
   */
  advance(dtMs: number, maxCatchUpMs = MAX_CATCH_UP_MS): void {
    // Paused or waiting for the intro: stop calling step altogether. Nothing is lost, because every
    // timer (patience, power, waves) lives in game state and only moves when step runs.
    if (this.ended || this.paused) return;
    if (this.holding) {
      this.holdMs -= Math.min(dtMs, maxCatchUpMs);
      if (this.holdMs <= 0) {
        this.holdMs = 0;
        this.out.go?.();
      }
      return;
    }
    let dt = Math.min(dtMs, maxCatchUpMs);
    if (this.countdownMs > 0) {
      // Time left over after the countdown ends still counts toward the first tick.
      const used = Math.min(this.countdownMs, dt);
      this.countdownMs -= used;
      dt -= used;
    }
    this.acc += dt;
    while (this.acc >= TICK_MS && !this.ended) {
      const r = step(this.state, this.pending);
      this.pending = [];
      this.state = r.state;
      this.acc -= TICK_MS;
      if (r.events.length > 0) this.out.events(this.state.tick, r.events);
      if (this.state.tick % SNAPSHOT_EVERY_TICKS === 0 || this.state.phase === 'finished') {
        this.out.snapshot(this.state.tick, this.state);
      }
      const end = r.events.find((e) => e.type === 'levelEnd');
      if (end?.type === 'levelEnd') {
        this.ended = true;
        this.out.end(end.score, end.stars);
      }
    }
  }
}
