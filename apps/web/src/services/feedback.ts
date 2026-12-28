import type { GameEvent } from '@loco/shared';
import { ensureAudio, getGraph, installAudioLifecycle, onUnlock, rampTo } from './audio/context';
import type { SfxId } from './audio/manifest';
import { applyMusicVolume, setMusicCombo, playStinger } from './audio/music';
import { playNotes } from './audio/fallback';
import { playSfx, preloadSfx, startLoop, stopLoop } from './audio/sfx';
import { playTruckArrival } from './audio/truck';
import { busGain, masterGain, setBusVolume, setMasterVolume as storeMasterVolume } from './audio/volume';

export { duckMusic, playMusic, setMusicOn, setMusicRush, stopMusic } from './audio/music';
export type { MusicTrack } from './audio/music';
export { setLoopsMuted, stopAllLoops } from './audio/sfx';

let soundOn = true;
let hapticsOn = true;

// Unlock on the first gesture anywhere, and start downloading effects right after it (never
// before: audio must not compete with the first render on 4G).
installAudioLifecycle();
onUnlock(() => {
  // The master volume is applied when the graph is built (audio/context.ts), so nothing to do for it here.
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
 * Set the master volume over music and effects. 0 mutes everything, haptics included.
 * @param percent - 0 to 100
 */
export function setMasterVolume(percent: number): void {
  storeMasterVolume(percent);
  soundOn = masterGain() > 0;
  const g = getGraph();
  if (g) rampTo(g.master.gain, masterGain(), 0.1);
}

/**
 * Whether this browser can vibrate at all. iOS Safari cannot, so the settings screen shows the
 * haptics switch as unavailable there.
 * @returns true when the Vibration API exists
 */
export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/**
 * Turn haptics on or off on their own. The master sound switch still silences them too.
 * @param on - whether the device may vibrate
 */
export function setHapticsOn(on: boolean): void {
  hapticsOn = on;
}

/**
 * Set the music volume and apply it to the running music at once.
 * @param percent - 0 to 100
 */
export function setMusicVolume(percent: number): void {
  setBusVolume('music', percent);
  applyMusicVolume();
}

/**
 * Set the sound effects volume. The next effect uses it; running ones finish at the old level.
 * @param percent - 0 to 100
 */
export function setSfxVolume(percent: number): void {
  setBusVolume('sfx', percent);
  const g = getGraph();
  if (g) rampTo(g.sfx.gain, busGain('sfx'), 0.05);
}

/**
 * Play the tap sound as a sample of the current effects volume (when the slider is released).
 */
export function previewSfx(): void {
  ensureAudio();
  sfx('tap');
}

/**
 * Light haptic pulse. Silently does nothing where unsupported (iOS Safari has no Vibration API).
 * @param pattern - milliseconds on/off
 */
export function haptic(pattern: number | number[]): void {
  if (!soundOn || !hapticsOn) return;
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

/**
 * The title screen's truck rolling in: engine, brakes and two beeps, timed to the animation.
 * Silent until the browser allows audio (the first tap), and when sound is off.
 * @param delaySec - seconds until the truck starts rolling
 * @param driveSec - seconds the truck rolls before it stops
 */
export function truckArrivalFeedback(delaySec: number, driveSec: number): void {
  if (soundOn) playTruckArrival(delaySec, driveSec);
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
 * Power sounds, synthesized (no files): a rising two-note warning as the load nears the limit, a
 * falling thud when the fuse blows and a bright rise when it is reset.
 * @param kind - which sound
 */
export function powerFeedback(kind: 'warn' | 'blown' | 'reset'): void {
  const g = getGraph();
  if (!soundOn || !g) return;
  if (kind === 'warn') playNotes([[520, 0.12, 'triangle', 0.12], [780, 0.2, 'triangle', 0.12, undefined, 0.12]], g.sfx);
  else if (kind === 'blown') {
    playNotes([[300, 0.5, 'sawtooth', 0.14, 70]], g.sfx);
    haptic([40, 30, 40]);
  } else {
    playNotes([[400, 0.12, 'square', 0.07], [600, 0.12, 'square', 0.07, undefined, 0.1], [900, 0.25, 'triangle', 0.12, undefined, 0.2]], g.sfx);
    haptic(15);
  }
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
    case 'plateReturned':
    case 'plateWashed':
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
    case 'smoking':
      // The warning tone before a fire; the smoke column in the scene is the visual half.
      sfx('ticket_expired');
      haptic([20, 30, 20]);
      return;
    case 'ignited':
      sfx('burnt');
      haptic([40, 40, 40]);
      return;
    case 'extinguished':
      sfx('perfect');
      haptic(14);
      return;
    case 'chopStarted':
      sfx('chop_start');
      return;
    case 'workStarted':
      // Machines (tap, blender) reuse the knife-start and ready sounds until they get their own.
      sfx('chop_start');
      return;
    case 'workDone':
      sfx('cooked');
      haptic(12);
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
    case 'comboPart':
      // One part of a combo ticked off: the base chime, no streak change to sing about.
      sfx('served_x1');
      haptic(12);
      return;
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
    case 'layerRejected':
      // Wrong layer on an ordered dish: the plain "blocked" cue already played; add the rejection thud.
      sfx('rejected');
      return;
    case 'ticketNew':
      sfx('ticket_new');
      return;
    case 'waveIncoming': {
      // A rising three-note tone before a burst of orders. Synthesized: it is a one-off cue.
      const g = getGraph();
      if (g && soundOn) {
        playNotes(
          [
            [440, 0.16, 'triangle', 0.1],
            [554, 0.16, 'triangle', 0.1, undefined, 0.16],
            [660, 0.32, 'triangle', 0.12, 880, 0.32],
          ],
          g.sfx,
        );
      }
      haptic([15, 40, 15]);
      return;
    }
    case 'turnIncoming': {
      // A low two-note rumble before the truck turns. Synthesized: it is a one-off cue.
      const g = getGraph();
      if (g && soundOn) {
        playNotes(
          [
            [196, 0.22, 'sawtooth', 0.08, 165],
            [196, 0.22, 'sawtooth', 0.08, 165, 0.3],
          ],
          g.sfx,
        );
      }
      haptic([20, 50, 20]);
      return;
    }
    case 'truckTurned': {
      // A soft thud as things slide; silent when nothing moved.
      const g = getGraph();
      if (g && soundOn && event.slid > 0) playNotes([[130, 0.25, 'triangle', 0.14, 70]], g.sfx);
      if (event.slid > 0) haptic(25);
      return;
    }
    case 'ticketExpired':
      sfx('ticket_expired');
      // A walk-out ends the streak, so the combo layer drops out with it.
      setMusicCombo(1);
      haptic([20, 30, 20]);
      return;
    case 'levelEnd':
      playStinger(event.stars);
      return;
    case 'dashed':
      sfx('dash');
      return;
    case 'powerBlown':
      powerFeedback('blown');
      return;
    case 'powerReset':
      powerFeedback('reset');
      return;
    case 'moverWarn': {
      // Two short ticks half a second before a rail cart leaves; the ghost cart is the visual twin.
      const g = getGraph();
      if (g && soundOn) {
        playNotes(
          [
            [880, 0.05, 'square', 0.05],
            [880, 0.05, 'square', 0.05, undefined, 0.12],
          ],
          g.sfx,
        );
      }
      haptic(10);
      return;
    }
    case 'moverArrived':
    case 'nudged':
      // Silent on purpose: the cart's motion and the chef's hop are the feedback.
      return;
  }
}
