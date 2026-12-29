import { DEFAULT_LOOK, TICK_MS, createGame, getLevel, step } from '@loco/shared';
import type { ChefLook, Command, GameEvent, GameState, LevelDef, SeatLook, Vec } from '@loco/shared';

const COUNTDOWN_MS = 3000;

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
/** Longest real time we will catch up in one frame, so a backgrounded tab does not fast-forward. */
const MAX_FRAME_MS = 250;

/**
 * Runs the engine in the browser (solo play). It owns the clock: real time is accumulated and
 * the engine is stepped in fixed TICK_MS slices, so solo behaves exactly like the future server.
 */
export class LocalHost implements GameHost {
  /** Solo always drives chef 0. */
  readonly seat = 0;
  /** Solo has one chef: the seat colour red plus the look saved on this device. */
  readonly looks: readonly SeatLook[];
  readonly level: LevelDef;
  state: GameState;
  /** State one tick ago, kept so the renderer can interpolate between ticks. */
  prev: GameState;
  /** Milliseconds of countdown left before the level clock starts. */
  countdownMs = COUNTDOWN_MS;
  paused = false;
  /** Called after every engine tick with that tick's events. */
  onTick: (state: GameState, events: GameEvent[]) => void = () => {};

  private acc = 0;
  private pending: Command[] = [];

  /**
   * @param levelId - level to play
   * @param seed - RNG seed
   * @param look - skin and hat for the chef (cosmetic only)
   */
  constructor(levelId: string, seed: number, look: ChefLook = DEFAULT_LOOK) {
    this.looks = [{ color: 'red', skin: look.skin, hat: look.hat }];
    this.level = getLevel(levelId);
    this.state = createGame(levelId, seed, 1);
    this.prev = this.state;
  }

  /** Intents waiting for the next tick. Tests use it to know a tap has reached the engine. */
  get pendingCount(): number {
    return this.pending.length;
  }

  /** True while the player can act. */
  get running(): boolean {
    return this.countdownMs <= 0 && !this.paused && this.state.phase === 'playing';
  }

  /**
   * Queue an intent for the next tick. Ignored during the countdown and pause.
   * @param command - what the player wants
   */
  send(command: Command): void {
    if (this.running) this.pending.push(command);
  }

  /**
   * Advance by real elapsed time. Call once per rendered frame.
   * @param dtMs - milliseconds since the last frame
   */
  update(dtMs: number): void {
    if (this.paused) return;
    const dt = Math.min(dtMs, MAX_FRAME_MS);
    if (this.countdownMs > 0) {
      this.countdownMs = Math.max(0, this.countdownMs - dt);
      this.onTick(this.state, []);
      return;
    }
    if (this.state.phase !== 'playing') return;
    this.acc += dt;
    while (this.acc >= TICK_MS && this.state.phase === 'playing') {
      const result = step(this.state, this.pending);
      this.pending = [];
      this.prev = this.state;
      this.state = result.state;
      this.acc -= TICK_MS;
      this.onTick(this.state, result.events);
    }
  }

  /**
   * Chef position blended between the last two ticks, for smooth 60 fps motion at 20 Hz.
   * @param chefId - which chef
   * @returns position in tile units
   */
  chefPos(chefId: number): Vec {
    const a = this.prev.chefs[chefId]?.pos;
    const b = this.state.chefs[chefId]?.pos;
    if (!a || !b) return { x: 0, y: 0 };
    const t = this.state.phase === 'playing' ? Math.min(1, this.acc / TICK_MS) : 1;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
}
