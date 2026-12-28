import { busGain, masterGain } from './volume';

/** The audio graph: master -> destination, with separate effect and music buses under it. */
export interface AudioGraph {
  ctx: AudioContext;
  master: GainNode;
  sfx: GainNode;
  music: GainNode;
}

let graph: AudioGraph | null = null;
let failed = false;
let unlocked = false;
const unlockCallbacks: (() => void)[] = [];

/** The AudioContext constructor, including the prefixed one on old iOS Safari. */
function contextConstructor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext;
}

/**
 * The audio graph if it has been created, else null. Never creates it: creation must happen in
 * a user gesture (see `ensureAudio`).
 */
export function getGraph(): AudioGraph | null {
  return graph;
}

/** True once the context has run at least once (a gesture has unlocked audio). */
export function isUnlocked(): boolean {
  return unlocked;
}

/**
 * Run a callback once audio is unlocked (immediately if it already is). Used to start loading
 * files and music only after the first gesture, so audio never competes with first render.
 * @param cb - what to run
 */
export function onUnlock(cb: () => void): void {
  if (unlocked) cb();
  else unlockCallbacks.push(cb);
}

/** Mark audio unlocked and flush the waiting callbacks. */
function markUnlocked(): void {
  if (unlocked) return;
  unlocked = true;
  for (const cb of unlockCallbacks.splice(0)) {
    try {
      cb();
    } catch {
      // A failing listener must not stop the others.
    }
  }
}

/**
 * Create the audio graph (first call) and resume it if the browser suspended or interrupted it.
 * Call from a user gesture: mobile browsers only allow audio to start there.
 * @returns the graph, or null when Web Audio is unavailable
 */
export function ensureAudio(): AudioGraph | null {
  if (failed) return null;
  try {
    if (!graph) {
      const Ctor = contextConstructor();
      if (!Ctor) {
        failed = true;
        return null;
      }
      const ctx = new Ctor();
      const master = ctx.createGain();
      const sfx = ctx.createGain();
      const music = ctx.createGain();
      master.gain.value = masterGain();
      sfx.gain.value = busGain('sfx');
      music.gain.value = busGain('music');
      sfx.connect(master);
      music.connect(master);
      master.connect(ctx.destination);
      graph = { ctx, master, sfx, music };
      ctx.addEventListener?.('statechange', () => {
        if (ctx.state === 'running') markUnlocked();
      });
    }
    const { ctx } = graph;
    // iOS reports 'interrupted' after a call or Siri; both it and 'suspended' need a resume in a gesture.
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().then(markUnlocked, () => {});
    } else if (ctx.state === 'running') {
      markUnlocked();
    }
    return graph;
  } catch {
    failed = true;
    graph = null;
    return null;
  }
}

/**
 * Ramp an AudioParam to a value without clicks, cancelling any ramp in flight.
 * @param param - gain or other parameter
 * @param value - target
 * @param seconds - ramp length
 */
export function rampTo(param: AudioParam, value: number, seconds: number): void {
  if (!graph) return;
  const now = graph.ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + Math.max(0.01, seconds));
}

let listenersInstalled = false;

/**
 * Listen for any gesture anywhere to unlock or resume audio, and pause audio while the page is
 * hidden. The listeners stay installed because iOS can interrupt the context again at any time,
 * and only a later gesture may resume it.
 */
export function installAudioLifecycle(): void {
  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;
  const unlock = (): void => {
    // Only touch the context if it needs it, so ordinary taps cost nothing.
    if (!graph || graph.ctx.state !== 'running') ensureAudio();
  };
  // touchend/pointerup rather than *start/*down: older iOS only unlocks on the end of a touch.
  for (const type of ['pointerup', 'touchend', 'keydown', 'click']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!graph) return;
    try {
      if (document.hidden) void graph.ctx.suspend().catch(() => {});
      else if (unlocked) void graph.ctx.resume().catch(() => {});
    } catch {
      // Ignore: audio is a bonus.
    }
  });
}
