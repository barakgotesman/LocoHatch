import { create } from 'zustand';
import { TICKS_PER_SEC } from '@loco/shared';
import type { GameState, LevelDef, Ticket } from '@loco/shared';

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
  paused: boolean;
  /** Short-lived "+points" pop-ups. */
  pops: { id: number; text: string }[];
  sync: (state: GameState, level: LevelDef, countdownMs: number) => void;
  setPaused: (paused: boolean) => void;
  addPop: (text: string) => void;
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
  paused: false,
  pops: [] as { id: number; text: string }[],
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
    });
  },
  setPaused: (paused) => set({ paused }),
  addPop: (text) => {
    const id = ++popId;
    set((s) => ({ pops: [...s.pops, { id, text }] }));
    setTimeout(() => set((s) => ({ pops: s.pops.filter((p) => p.id !== id) })), 1100);
  },
  reset: () => set({ ...INITIAL }),
}));
