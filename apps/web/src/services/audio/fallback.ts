import { getGraph } from './context';
import type { SfxId } from './manifest';

/** One synthesized note: [start Hz, seconds, wave, peak gain, glide-to Hz?, delay s?]. */
type Note = [number, number, OscillatorType, number, number?, number?];

/**
 * Tiny oscillator versions of the main effects, used only while the real files are still loading
 * (the first second after the first tap) or if they failed to load. Keeps feedback instant and
 * never silent.
 */
const RECIPES: Partial<Record<SfxId, Note[]>> = {
  tap: [[620, 0.05, 'triangle', 0.07]],
  took: [[520, 0.08, 'triangle', 0.12]],
  placed: [[360, 0.08, 'triangle', 0.12]],
  plated: [[700, 0.09, 'triangle', 0.12]],
  sizzle_start: [[260, 0.18, 'sawtooth', 0.05, 180]],
  fry_start: [[240, 0.18, 'sawtooth', 0.05, 160]],
  cooked: [[880, 0.25, 'sine', 0.14], [1320, 0.3, 'sine', 0.08, undefined, 0.08]],
  fry_done: [[990, 0.25, 'sine', 0.14], [1480, 0.3, 'sine', 0.08, undefined, 0.08]],
  burnt: [[150, 0.5, 'sawtooth', 0.12, 90]],
  chop_start: [[900, 0.04, 'square', 0.05], [900, 0.04, 'square', 0.05, undefined, 0.12]],
  chopped: [[980, 0.18, 'triangle', 0.12]],
  served_x1: [[520, 0.12, 'triangle', 0.14], [650, 0.14, 'triangle', 0.14, undefined, 0.07]],
  served_x2: [[610, 0.12, 'triangle', 0.14], [762, 0.14, 'triangle', 0.14, undefined, 0.07], [915, 0.22, 'triangle', 0.14, undefined, 0.14]],
  served_x3: [[700, 0.12, 'triangle', 0.14], [875, 0.14, 'triangle', 0.14, undefined, 0.07], [1050, 0.22, 'triangle', 0.14, undefined, 0.14]],
  served_x4: [[790, 0.12, 'triangle', 0.14], [988, 0.14, 'triangle', 0.14, undefined, 0.07], [1185, 0.22, 'triangle', 0.14, undefined, 0.14]],
  trashed: [[300, 0.18, 'square', 0.06, 100]],
  trashed_burnt: [[300, 0.18, 'square', 0.06, 100]],
  rejected: [[170, 0.12, 'square', 0.07]],
  blocked: [[170, 0.12, 'square', 0.07]],
  ticket_new: [[740, 0.1, 'sine', 0.06]],
  ticket_expired: [[220, 0.35, 'sawtooth', 0.09, 110]],
  count_tick: [[880, 0.08, 'sine', 0.08]],
  count_go: [[1175, 0.25, 'sine', 0.1]],
};

/** The old level-end arpeggio, for when a stinger file is not available. */
export const STINGER_FALLBACK: Note[] = [
  [523, 0.2, 'triangle', 0.14],
  [659, 0.2, 'triangle', 0.14, undefined, 0.15],
  [784, 0.4, 'triangle', 0.14, undefined, 0.3],
];

/**
 * Play synthesized notes on a bus.
 * @param notes - what to play
 * @param out - node to connect to
 */
export function playNotes(notes: Note[], out: AudioNode): void {
  const g = getGraph();
  if (!g) return;
  for (const [freq, dur, type, gain, endFreq, delay = 0] of notes) {
    const t0 = g.ctx.currentTime + delay;
    const osc = g.ctx.createOscillator();
    const amp = g.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
}

/**
 * Synthesized stand-in for a sound effect, if one exists.
 * @param id - sound effect id
 * @param out - node to connect to
 */
export function playFallback(id: SfxId, out: AudioNode): void {
  const notes = RECIPES[id];
  if (notes) playNotes(notes, out);
}
