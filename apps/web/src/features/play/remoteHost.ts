import { TICK_MS, createGame, getLevel } from '@loco/shared';
import type { Command, GameEvent, GameState, Intent, LevelDef, SeatLook, Vec } from '@loco/shared';
import type { CoopClient } from '../../api-client/coopClient';
import type { GameHost } from '../../rendering/host';

/** The server snapshots every 2 ticks (10 Hz); movement is blended across that gap. */
const SNAPSHOT_MS = TICK_MS * 2;

/**
 * Turn an engine command into a wire intent. The chef index is dropped: the server decides it.
 * @param command - command built by the scene for this phone's seat
 * @returns the intent
 */
function toIntent(command: Command): Intent {
  switch (command.type) {
    case 'tapStation':
      return { type: 'tapStation', stationId: command.stationId };
    case 'tapFloor':
      return { type: 'tapFloor', to: command.to };
    case 'clearQueue':
      return { type: 'clearQueue' };
    case 'dash':
      return { type: 'dash', to: command.to };
  }
}

/**
 * Co-op host: the engine runs on the server, this phone only shows its snapshots and forwards
 * taps as intents. It keeps no rules; movement is interpolated between snapshots so 10 Hz
 * updates still look smooth at 60 fps.
 */
export class RemoteHost implements GameHost {
  readonly level: LevelDef;
  /** The server's seed for this game; tells a rejoin of the same game from a new one. */
  readonly seed: number;
  /** What every seat looks like, from game:start (absent from an older server: default chefs). */
  readonly looks: readonly SeatLook[] | undefined;
  state: GameState;
  /** Previous snapshot, the start point of interpolation. */
  private prev: GameState;
  countdownMs: number;
  /** Only stops this phone's taps; the shared game keeps going. */
  paused = false;
  /** The host paused the shared game: the server has stopped its clock, so nothing here advances either. */
  serverPaused = false;
  onServerPause: (paused: boolean) => void = () => {};
  /** Seats showing the AFK bubble. */
  readonly afk = new Set<number>();
  onGo: () => void = () => {};
  /** The server waits for every player to close the intro; its countdown starts at game:go. */
  private held: boolean;
  onTick: (state: GameState, events: GameEvent[]) => void = () => {};
  readonly pendingCount = 0;
  /** Milliseconds since the latest snapshot arrived. */
  private sinceSnapshot = 0;
  private readonly unsubscribe: (() => void)[] = [];

  /**
   * @param client - the party connection (listens for snapshots, sends intents)
   * @param seat - chef this phone drives
   * @param start - the game:start payload
   */
  constructor(
    private readonly client: Pick<CoopClient, 'on' | 'intent'>,
    readonly seat: number,
    start: { levelId: string; seed: number; players: number; countdownMs: number; looks?: SeatLook[]; hold?: boolean },
  ) {
    this.looks = start.looks;
    this.seed = start.seed;
    this.level = getLevel(start.levelId);
    // Same seed and player count as the server, so the first frame is right before any snapshot.
    this.state = createGame(start.levelId, start.seed, start.players);
    this.prev = this.state;
    this.countdownMs = start.countdownMs;
    this.held = start.hold === true;

    this.unsubscribe.push(
      client.on('game:go', ({ countdownMs }) => {
        this.held = false;
        this.countdownMs = countdownMs;
        this.onGo();
      }),
      client.on('game:afk', ({ seat, afk }) => {
        if (afk) this.afk.add(seat);
        else this.afk.delete(seat);
      }),
      client.on('game:paused', ({ paused }) => {
        this.serverPaused = paused;
        this.onServerPause(paused);
      }),
      client.on('game:snapshot', ({ state }) => {
        this.prev = this.state;
        this.state = state as GameState;
        this.sinceSnapshot = 0;
        this.countdownMs = 0;
        this.onTick(this.state, []);
      }),
      client.on('game:events', ({ events }) => {
        this.onTick(this.state, events as GameEvent[]);
      }),
    );
  }

  /** True while the server holds the start for players still reading the intro. */
  get holding(): boolean {
    return this.held;
  }

  /** True while this phone may send taps. */
  get running(): boolean {
    return this.countdownMs <= 0 && !this.held && !this.serverPaused && !this.paused && this.state.phase === 'playing';
  }

  /**
   * Forward a tap to the server.
   * @param command - command from the scene
   */
  send(command: Command): void {
    if (this.running) this.client.intent(toIntent(command));
  }

  /**
   * Advance local presentation time (countdown display and interpolation). Never steps rules.
   * @param dtMs - milliseconds since the last frame
   */
  update(dtMs: number): void {
    // Frozen while the server is paused or still waiting for the intro, like the server's own clock.
    if (this.serverPaused) return;
    if (this.countdownMs > 0 && !this.held) {
      this.countdownMs = Math.max(0, this.countdownMs - dtMs);
      this.onTick(this.state, []);
    }
    this.sinceSnapshot += dtMs;
  }

  /**
   * Chef position blended between the last two snapshots.
   * @param chefId - which chef
   * @returns position in tile units
   */
  chefPos(chefId: number): Vec {
    const a = this.prev.chefs[chefId]?.pos;
    const b = this.state.chefs[chefId]?.pos;
    if (!a || !b) return { x: 0, y: 0 };
    const t = Math.min(1, this.sinceSnapshot / SNAPSHOT_MS);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  /** Stop listening to the server (when leaving the play screen). The party connection stays open. */
  dispose(): void {
    for (const off of this.unsubscribe) off();
  }
}
