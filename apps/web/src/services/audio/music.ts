import { getSound, loadAll, loadSound } from './buffers';
import { getGraph, isUnlocked, onUnlock, rampTo } from './context';
import { playNotes, STINGER_FALLBACK } from './fallback';
import { MUSIC_FILES } from './manifest';
import type { MusicId } from './manifest';
import { MIX } from './mix';
import { busGain } from './volume';
import { playSfx, stopAllLoops } from './sfx';

/** A screen-level music choice. */
export type MusicTrack = 'menu' | 'play';

/** One playing music layer. */
interface Channel {
  src: AudioBufferSourceNode;
  amp: GainNode;
}

/** What is playing now. For 'play' it is either the main+combo pair or the rush loop. */
interface Current {
  track: MusicTrack;
  main: Channel | null;
  combo: Channel | null;
  rush: Channel | null;
}

let desired: MusicTrack | null = null;
let current: Current | null = null;
let rushOn = false;
let comboLevel = 1;
let musicOn = true;
let ducked = false;
let token = 0;
let duckNode: GainNode | null = null;
let waitingForUnlock = false;

/** The gain node every music layer feeds; pausing ducks it in one move. */
function musicInput(): GainNode | null {
  const g = getGraph();
  if (!g) return null;
  if (!duckNode) {
    duckNode = g.ctx.createGain();
    duckNode.gain.value = ducked ? MIX.duck : 1;
    duckNode.connect(g.music);
    g.music.gain.value = musicOn ? busGain('music') : 0;
  }
  return duckNode;
}

/**
 * Start one looping layer at an exact context time, so layers that start together stay
 * sample-locked (the combo layer must sit exactly on the beat of the play loop).
 * @param id - music file
 * @param at - context time to start
 * @param gain - target level
 * @param fadeSec - fade-in length (0 = start at full level)
 */
function startChannel(id: MusicId, at: number, gain: number, fadeSec: number): Channel | null {
  const g = getGraph();
  const input = musicInput();
  const info = MUSIC_FILES[id];
  const sound = getSound(info.file);
  if (!g || !input || !sound || !info.loop) return null;
  const src = g.ctx.createBufferSource();
  src.buffer = sound.buffer;
  src.loop = true;
  src.loopStart = info.loop.start;
  src.loopEnd = info.loop.end;
  const amp = g.ctx.createGain();
  src.connect(amp).connect(input);
  amp.gain.setValueAtTime(fadeSec > 0 ? 0 : gain, at);
  if (fadeSec > 0) amp.gain.linearRampToValueAtTime(gain, at + fadeSec);
  src.start(at, info.loop.start);
  return { src, amp };
}

/**
 * Fade a layer out and stop it.
 * @param ch - layer, may be null
 * @param fadeSec - fade length
 */
function stopChannel(ch: Channel | null, fadeSec: number): void {
  const g = getGraph();
  if (!g || !ch) return;
  try {
    rampTo(ch.amp.gain, 0, fadeSec);
    ch.src.stop(g.ctx.currentTime + fadeSec + 0.05);
  } catch {
    // Already stopped.
  }
}

/** Stop everything in `current` with a fade. */
function stopCurrent(fadeSec: number): void {
  if (!current) return;
  stopChannel(current.main, fadeSec);
  stopChannel(current.combo, fadeSec);
  stopChannel(current.rush, fadeSec);
  current = null;
}

/** Files a track needs before it can start, plus files worth fetching in the background. */
function filesFor(track: MusicTrack): { needed: MusicId[]; prefetch: MusicId[] } {
  return track === 'menu'
    ? { needed: ['menu'], prefetch: [] }
    : { needed: ['play', 'play_combo'], prefetch: ['rush', 'end_0', 'end_1', 'end_2', 'end_3'] };
}

/** Start the play layers (main + combo) or the rush layer, depending on the rush flag. */
function startPlayLayers(cur: Current, fadeSec: number): void {
  const g = getGraph();
  if (!g) return;
  const at = g.ctx.currentTime + 0.05;
  if (rushOn) {
    cur.rush = startChannel('rush', at, 1, fadeSec);
    if (!cur.rush) {
      // Rush loop not downloaded yet: fetch it and switch over when it arrives.
      void loadSound(g.ctx, MUSIC_FILES.rush.file, false).then(() => {
        if (current === cur && rushOn && !cur.rush) {
          stopChannel(cur.main, MIX.crossfadeSec);
          stopChannel(cur.combo, MIX.crossfadeSec);
          cur.main = cur.combo = null;
          cur.rush = startChannel('rush', g.ctx.currentTime + 0.05, 1, MIX.crossfadeSec);
        }
      });
      if (!cur.main) {
        cur.main = startChannel('play', at, 1, fadeSec);
        cur.combo = startChannel('play_combo', at, MIX.combo[comboLevel] ?? 0, 0);
      }
    }
  } else {
    cur.main = startChannel('play', at, 1, fadeSec);
    cur.combo = startChannel('play_combo', at, MIX.combo[comboLevel] ?? 0, 0);
  }
}

/** Bring what is playing in line with what the screens asked for. */
function reconcile(): void {
  const g = getGraph();
  if (!g || !isUnlocked()) return;
  if (current?.track === desired) return;
  stopCurrent(MIX.crossfadeSec);
  if (!desired) return;
  const track = desired;
  const my = ++token;
  const { needed, prefetch } = filesFor(track);
  void loadAll(g.ctx, needed.map((id) => [MUSIC_FILES[id].file, false])).then(() => {
    // Ignore if the player moved on while the files were downloading.
    if (my !== token || desired !== track || current) return;
    const cur: Current = { track, main: null, combo: null, rush: null };
    if (track === 'menu') cur.main = startChannel('menu', g.ctx.currentTime + 0.05, 1, 1.2);
    else startPlayLayers(cur, 0.3);
    current = cur;
    void loadAll(g.ctx, prefetch.map((id) => [MUSIC_FILES[id].file, MUSIC_FILES[id].loop === null]), 2);
  });
}

/**
 * Ask for a screen's music. Safe to call any time, even before audio is unlocked: the request is
 * remembered and starts after the first gesture. Calling it for the track already playing keeps
 * it going (no restart) but resets the rush and combo state, as a new level would.
 * @param track - 'menu' for home, 'play' for a level
 */
export function playMusic(track: MusicTrack): void {
  try {
    const wasRush = rushOn;
    desired = track;
    rushOn = false;
    setMusicCombo(1);
    stopAllLoops();
    if (!isUnlocked()) {
      if (!waitingForUnlock) {
        waitingForUnlock = true;
        onUnlock(reconcile);
      }
      return;
    }
    if (current?.track === track && track === 'play' && wasRush) {
      // Restarting a level during rush: go back to the calm loop.
      stopChannel(current.rush, MIX.crossfadeSec);
      current.rush = null;
      startPlayLayers(current, MIX.crossfadeSec);
    }
    reconcile();
  } catch {
    // Music is optional.
  }
}

/**
 * Fade the music out and forget the request.
 * @param fadeSec - fade length
 */
export function stopMusic(fadeSec = 0.6): void {
  desired = null;
  token++;
  try {
    stopCurrent(fadeSec);
  } catch {
    // Ignore.
  }
}

/**
 * Switch the gameplay music between the calm loop and the rush loop (the last 30 s). Cheap and
 * idempotent: call it every tick with the HUD's rush flag. Entering rush also plays the
 * rush-hour whistle.
 * @param on - true while in rush time
 */
export function setMusicRush(on: boolean): void {
  if (on === rushOn) return;
  rushOn = on;
  try {
    if (on && desired === 'play') playSfx('rush');
    const cur = current;
    if (!cur || cur.track !== 'play') return;
    if (on) {
      if (getSound(MUSIC_FILES.rush.file)) {
        stopChannel(cur.main, MIX.crossfadeSec);
        stopChannel(cur.combo, MIX.crossfadeSec);
        cur.main = cur.combo = null;
      }
      startPlayLayers(cur, MIX.crossfadeSec);
    } else {
      stopChannel(cur.rush, MIX.crossfadeSec);
      cur.rush = null;
      if (!cur.main) startPlayLayers(cur, MIX.crossfadeSec);
    }
  } catch {
    // Ignore.
  }
}

/**
 * Raise or lower the combo layer with the streak multiplier, so the combo is audible in the music.
 * @param multiplier - 1 (no streak) to 4
 */
export function setMusicCombo(multiplier: number): void {
  comboLevel = Math.max(1, Math.min(MIX.combo.length - 1, Math.round(multiplier)));
  const combo = current?.combo;
  if (combo) rampTo(combo.amp.gain, MIX.combo[comboLevel] ?? 0, 0.4);
}

/**
 * End the level: fade the loop out and play the stinger for the star count.
 * @param stars - 0 to 3
 */
export function playStinger(stars: number): void {
  stopMusic(0.3);
  stopAllLoops();
  const g = getGraph();
  if (!g || g.ctx.state !== 'running') return;
  try {
    const n = Math.max(0, Math.min(3, Math.round(stars)));
    const id = `end_${n}` as MusicId;
    const sound = getSound(MUSIC_FILES[id].file);
    if (!sound) {
      playNotes(STINGER_FALLBACK, g.sfx);
      return;
    }
    const src = g.ctx.createBufferSource();
    src.buffer = sound.buffer;
    const amp = g.ctx.createGain();
    amp.gain.value = MIX.stinger;
    // Straight to the music bus, past the pause duck: the results screen is not "paused".
    src.connect(amp).connect(g.music);
    src.start(g.ctx.currentTime + 0.15, sound.offset);
  } catch {
    // Ignore.
  }
}

/**
 * Lower the music while the pause menu is open.
 * @param on - true while paused
 */
export function duckMusic(on: boolean): void {
  ducked = on;
  const input = musicInput();
  if (input) rampTo(input.gain, on ? MIX.duck : 1, 0.3);
}

/**
 * Music on or off on its own (effects keep playing). The overall sound toggle mutes both.
 * @param on - whether music plays
 */
export function setMusicOn(on: boolean): void {
  musicOn = on;
  applyMusicVolume(0.3);
}

/**
 * Bring the music bus to the player's chosen volume (or to silence while music is off). Called
 * when the volume slider moves, so the change is heard at once.
 * @param seconds - ramp length, short enough to follow a dragged slider without clicks
 */
export function applyMusicVolume(seconds = 0.08): void {
  const g = getGraph();
  if (g) rampTo(g.music.gain, musicOn ? busGain('music') : 0, seconds);
}
