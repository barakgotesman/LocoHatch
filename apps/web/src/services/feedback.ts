import type { GameEvent } from '@loco/shared';

let ctx: AudioContext | null = null;
let soundOn = true;

/**
 * Create the audio context. Mobile browsers only allow audio after a user gesture, so call
 * this from a tap handler (the Play button).
 */
export function unlockAudio(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/**
 * Turn sound effects on or off.
 * @param on - whether sound plays
 */
export function setSoundOn(on: boolean): void {
  soundOn = on;
}

/**
 * Play one short synthesized note. No audio files in the grey-box.
 * @param freq - start frequency in Hz
 * @param dur - length in seconds
 * @param type - oscillator shape
 * @param gain - peak volume, 0 to 1
 * @param endFreq - optional frequency to glide to
 * @param delay - seconds before starting
 */
function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, endFreq?: number, delay = 0): void {
  if (!ctx || !soundOn) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/**
 * Light haptic pulse. Silently does nothing where unsupported (iOS Safari has no Vibration API).
 * @param pattern - milliseconds on/off
 */
export function haptic(pattern: number | number[]): void {
  if (!soundOn) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Some browsers throw outside a user gesture; haptics are optional.
  }
}

/** Immediate acknowledgement of a tap, played before the engine has even processed it. */
export function tapFeedback(): void {
  tone(620, 0.05, 'triangle', 0.07);
  haptic(6);
}

/**
 * Sound and haptics for an engine event.
 * @param event - what happened
 */
export function eventFeedback(event: GameEvent): void {
  switch (event.type) {
    case 'took':
      tone(520, 0.08, 'triangle');
      return;
    case 'placed':
      tone(360, 0.08, 'triangle');
      return;
    case 'plated':
      tone(700, 0.09, 'triangle');
      haptic(8);
      return;
    case 'cookStarted':
      tone(260, 0.18, 'sawtooth', 0.05, 180);
      return;
    case 'cooked':
      tone(880, 0.25, 'sine', 0.14);
      tone(1320, 0.3, 'sine', 0.08, undefined, 0.08);
      haptic(12);
      return;
    case 'burnt':
      tone(150, 0.5, 'sawtooth', 0.12, 90);
      haptic([30, 40, 30]);
      return;
    case 'chopStarted':
      tone(900, 0.04, 'square', 0.05);
      tone(900, 0.04, 'square', 0.05, undefined, 0.12);
      return;
    case 'chopped':
      tone(980, 0.18, 'triangle', 0.12);
      haptic(10);
      return;
    case 'served': {
      // The chime climbs with the streak multiplier, so the combo can be heard.
      const base = 520 + (event.multiplier - 1) * 90;
      tone(base, 0.12, 'triangle', 0.14);
      tone(base * 1.25, 0.14, 'triangle', 0.14, undefined, 0.07);
      tone(base * 1.5, 0.22, 'triangle', 0.14, undefined, 0.14);
      haptic([12, 30, 18]);
      return;
    }
    case 'trashed':
      tone(300, 0.18, 'square', 0.06, 100);
      return;
    case 'rejected':
    case 'blocked':
      tone(170, 0.12, 'square', 0.07);
      haptic(15);
      return;
    case 'ticketNew':
      tone(740, 0.1, 'sine', 0.06);
      return;
    case 'ticketExpired':
      tone(220, 0.35, 'sawtooth', 0.09, 110);
      haptic([20, 30, 20]);
      return;
    case 'levelEnd':
      tone(523, 0.2, 'triangle', 0.14);
      tone(659, 0.2, 'triangle', 0.14, undefined, 0.15);
      tone(784, 0.4, 'triangle', 0.14, undefined, 0.3);
      return;
  }
}
