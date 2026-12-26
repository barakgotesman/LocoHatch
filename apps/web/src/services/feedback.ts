import type { GameEvent } from '@loco/shared';
import { ensureAudio, getGraph, installAudioLifecycle, onUnlock, rampTo } from './audio/context';
import type { SfxId } from './audio/manifest';
import { setMusicCombo, playStinger } from './audio/music';
import { playSfx, preloadSfx, startLoop, stopLoop } from './audio/sfx';

export { duckMusic, playMusic, setMusicOn, setMusicRush, stopMusic } from './audio/music';
export type { MusicTrack } from './audio/music';
export { setLoopsMuted, stopAllLoops } from './audio/sfx';

let soundOn = true;

// Unlock on the first gesture anywhere, and start downloading effects right after it (never
// before: audio must not compete with the first render on 4G).
installAudioLifecycle();
onUnlock(() => {
  // The sound toggle may have been set before the audio graph existed.
  const g = getGraph();
  if (g && !soundOn) g.master.gain.value = 0;
  void preloadSfx();
});

/**
 * Create and resume the audio context. Mobile browsers only allow audio after a user gesture, so
 * call this from a tap handler (the Play button). A global gesture listener also does this, so
 * calling it is a belt-and-braces measure.
 */
export function unlockAudio(): void {
  ensureAudio();
}

/**
 * Turn all sound (effects, music) and haptics on or off.
 * @param on - whether sound plays
 */
export function setSoundOn(on: boolean): void {
  soundOn = on;
  const g = getGraph();
  if (g) rampTo(g.master.gain, on ? 1 : 0, 0.15);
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

/**
 * Play an effect if sound is on.
 * @param id - effect
 * @param delay - seconds from now
 */
function sfx(id: SfxId, delay = 0): void {
  if (soundOn) playSfx(id, { delay });
}

/** Immediate acknowledgement of a tap, played before the engine has even processed it. */
export function tapFeedback(): void {
  // A tap is a gesture: resume audio here too in case iOS interrupted it.
  ensureAudio();
  sfx('tap');
  haptic(6);
}

/**
 * Whether a station is a fryer. Fryers reuse the grill's cook events; only the sound differs.
 * @param stationId - station id from the event
 */
function isFryer(stationId: string): boolean {
  return stationId.startsWith('fryer');
}

let lastCountdown = 0;

/**
 * Countdown beeps before a level: a tick on 3, 2, 1 and a bell on GO. Call it every tick with the
 * HUD's whole-seconds countdown; it only sounds when the number changes.
 * @param secondsLeft - whole seconds of countdown left, 0 when playing
 */
export function countdownFeedback(secondsLeft: number): void {
  if (secondsLeft === lastCountdown) return;
  if (secondsLeft > 0 && secondsLeft <= 3) sfx('count_tick');
  else if (secondsLeft === 0 && lastCountdown > 0) sfx('count_go');
  lastCountdown = secondsLeft;
}

/**
 * Sound and haptics for an engine event. Display only: it reads event facts, never game rules.
 * @param event - what happened
 */
export function eventFeedback(event: GameEvent): void {
  switch (event.type) {
    case 'took':
      // Lifting food off the grill or out of the fryer ends its ambience loop.
      stopLoop(event.stationId);
      sfx('took');
      return;
    case 'placed':
      sfx('placed');
      return;
    case 'plated':
      sfx('plated');
      haptic(8);
      return;
    case 'cookStarted':
      if (isFryer(event.stationId)) {
        sfx('fry_start');
        if (soundOn) startLoop(event.stationId, 'fry_loop');
      } else {
        sfx('sizzle_start');
        if (soundOn) startLoop(event.stationId, 'sizzle_loop');
      }
      return;
    case 'cooked':
      sfx(isFryer(event.stationId) ? 'fry_done' : 'cooked');
      haptic(12);
      return;
    case 'burnt':
      stopLoop(event.stationId, 0.6);
      sfx('burnt');
      haptic([30, 40, 30]);
      return;
    case 'chopStarted':
      sfx('chop_start');
      return;
    case 'chopped':
      sfx('chopped');
      haptic(10);
      return;
    case 'served': {
      // The chime climbs with the streak multiplier, so the combo can be heard.
      const level = Math.max(1, Math.min(4, event.multiplier));
      sfx(`served_x${level}` as SfxId);
      if (event.perfect > 0) sfx('perfect', 0.08);
      if (event.tip > 0) sfx('coin', 0.18);
      setMusicCombo(event.inOrder ? event.multiplier : 1);
      haptic([12, 30, 18]);
      return;
    }
    case 'trashed':
      sfx(event.burnt ? 'trashed_burnt' : 'trashed');
      return;
    case 'rejected':
      sfx('rejected');
      haptic(15);
      return;
    case 'blocked':
      sfx('blocked');
      haptic(15);
      return;
    case 'ticketNew':
      sfx('ticket_new');
      return;
    case 'ticketExpired':
      sfx('ticket_expired');
      // A walk-out ends the streak, so the combo layer drops out with it.
      setMusicCombo(1);
      haptic([20, 30, 20]);
      return;
    case 'levelEnd':
      playStinger(event.stars);
      return;
    default: {
      // Events the engine does not emit yet (e.g. the chef dash) are matched by name, so they
      // sound as soon as the engine adds them without another change here.
      const type = (event as { type: string }).type;
      if (type === 'dashed') sfx('dash');
      return;
    }
  }
}
