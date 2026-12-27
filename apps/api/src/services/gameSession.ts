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
}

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

  /**
   * Queue a validated command for the next tick.
   * @param command - engine command with the chef already set by the server
   */
  push(command: Command): void {
    // Taps during the 3-2-1 are dropped, exactly as the solo host does.
    if (!this.ended && this.countdownMs <= 0) this.pending.push(command);
  }

  /**
   * Advance by real elapsed time.
   * @param dtMs - milliseconds since the last call
   * @param maxCatchUpMs - cap on real time caught up per call; only tests raise it
   */
  advance(dtMs: number, maxCatchUpMs = MAX_CATCH_UP_MS): void {
    if (this.ended) return;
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
