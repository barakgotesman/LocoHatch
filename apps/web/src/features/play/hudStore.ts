import { create } from 'zustand';
import { TICKS_PER_SEC, powerMeter } from '@loco/shared';
import type { GameState, LevelDef, PowerMeter, Ticket } from '@loco/shared';

/** A short-lived note over the kitchen: an order served, or a customer who gave up. */
export type PopEvent =
  | { kind: 'served'; ticketId: number; points: number; multiplier: number; perfect: boolean }
  | { kind: 'lost'; ticketId: number };

/** A queued note with its own id, so two alike never share a key. */
export type Pop = PopEvent & { id: number };

export interface HudState {
  tick: number;
  score: number;
  streak: number;
  tickets: Ticket[];
  remainingSec: number;
  rush: boolean;
  /** Whole seconds of countdown left, 0 when playing. */
  countdown: number;
  finished: boolean;
  /** Power meter; null on levels without a generator. */
  power: PowerMeter | null;
  paused: boolean;
  /** Short-lived served/lost pop-ups. */
  pops: Pop[];
  /** Counts wave warnings; the rail pulses whenever it changes. Presentation only. */
  wavePulse: number;
  sync: (state: GameState, level: LevelDef, countdownMs: number) => void;
  setPaused: (paused: boolean) => void;
  addPop: (pop: PopEvent) => void;
  pulseWave: () => void;
  reset: () => void;
}

let popId = 0;

const INITIAL = {
  tick: 0,
  score: 0,
  streak: 0,
  tickets: [] as Ticket[],
  remainingSec: 0,
  rush: false,
  countdown: 0,
  finished: false,
  power: null as PowerMeter | null,
  paused: false,
  pops: [] as Pop[],
  wavePulse: 0,
};

/** Snapshot of the game for the HUD. The renderer and engine never read from here. */
export const useHud = create<HudState>((set) => ({
  ...INITIAL,
  sync: (state, level, countdownMs) => {
    const remainingSec = Math.max(0, Math.ceil((level.durationSec * TICKS_PER_SEC - state.tick) / TICKS_PER_SEC));
    set({
      tick: state.tick,
      score: state.score,
      streak: state.streak,
      tickets: state.tickets,
      remainingSec,
      rush: remainingSec <= level.rushSec,
      countdown: Math.ceil(countdownMs / 1000),
      finished: state.phase === 'finished',
      power: powerMeter(state, level),
    });
  },
  setPaused: (paused) => set({ paused }),
  addPop: (pop) => {
    const id = ++popId;
    set((s) => ({ pops: [...s.pops, { ...pop, id }] }));
    setTimeout(() => set((s) => ({ pops: s.pops.filter((p) => p.id !== id) })), 1100);
  },
  pulseWave: () => set((s) => ({ wavePulse: s.wavePulse + 1 })),
  reset: () => set({ ...INITIAL }),
}));
