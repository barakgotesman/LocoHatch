import { getSound, loadAll } from './buffers';
import { getGraph, rampTo } from './context';
import { playFallback } from './fallback';
import { SFX_FILES } from './manifest';
import type { SfxId } from './manifest';
import { MIX, ruleFor } from './mix';

/** A playing one-shot, tracked for voice limiting. */
interface Voice {
  id: SfxId;
  src: AudioBufferSourceNode;
  low: boolean;
}

const voices: Voice[] = [];
const lastStart = new Map<SfxId, number>();
let loopBus: GainNode | null = null;

/** Options for one effect. */
export interface SfxOptions {
  /** Extra gain on top of the file's designed level. */
  gain?: number;
  /** Seconds from now. */
  delay?: number;
}

/** Load every effect, most frequent and most important first. */
export function preloadSfx(): Promise<void> {
  const g = getGraph();
  if (!g) return Promise.resolve();
  const first: SfxId[] = ['tap', 'took', 'placed', 'blocked', 'ticket_new', 'served_x1', 'cooked', 'sizzle_start', 'sizzle_loop'];
  const rest = (Object.keys(SFX_FILES) as SfxId[]).filter((id) => !first.includes(id));
  return loadAll(
    g.ctx,
    [...first, ...rest].map((id) => [SFX_FILES[id].file, SFX_FILES[id].loop === null]),
  );
}

/**
 * Stop and forget a voice.
 * @param v - the voice to cut
 */
function cut(v: Voice): void {
  try {
    v.src.stop();
  } catch {
    // Already stopped.
  }
  const i = voices.indexOf(v);
  if (i >= 0) voices.splice(i, 1);
}

/**
 * Play a sound effect, respecting per-sound rate limits and the global voice cap. Plays a
 * synthesized stand-in while the file is still loading. Never throws.
 * @param id - which effect
 * @param opts - gain and delay
 */
export function playSfx(id: SfxId, opts: SfxOptions = {}): void {
  const g = getGraph();
  if (!g || g.ctx.state !== 'running') return;
  try {
    const rule = ruleFor(id);
    const nowMs = performance.now() + (opts.delay ?? 0) * 1000;
    // Rate limit: the same event firing on consecutive ticks should read as one sound, not a buzz.
    if (nowMs - (lastStart.get(id) ?? -Infinity) < rule.minGapMs) return;

    const same = voices.filter((v) => v.id === id);
    if (same.length >= rule.maxVoices && same[0]) cut(same[0]);
    if (voices.length >= MIX.maxVoices) {
      // Busy moment: drop this sound if it is low priority, else make room by cutting a low one.
      const victim = voices.find((v) => v.low);
      if (rule.low || !victim) return;
      cut(victim);
    }
    lastStart.set(id, nowMs);

    const sound = getSound(SFX_FILES[id].file);
    if (!sound) {
      playFallback(id, g.sfx);
      return;
    }
    const src = g.ctx.createBufferSource();
    src.buffer = sound.buffer;
    if (rule.jitter) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * rule.jitter;
    let out: AudioNode = g.sfx;
    if (opts.gain !== undefined && opts.gain !== 1) {
      const amp = g.ctx.createGain();
      amp.gain.value = opts.gain;
      amp.connect(g.sfx);
      out = amp;
    }
    src.connect(out);
    const voice: Voice = { id, src, low: rule.low ?? false };
    voices.push(voice);
    src.onended = () => {
      const i = voices.indexOf(voice);
      if (i >= 0) voices.splice(i, 1);
      src.disconnect();
    };
    src.start(g.ctx.currentTime + (opts.delay ?? 0), sound.offset);
  } catch {
    // Audio is a bonus; never let it break the game.
  }
}

// --- Station ambience loops (grill sizzle, fryer bubbles) -------------------

interface LoopVoice {
  src: AudioBufferSourceNode;
  amp: GainNode;
  timer: ReturnType<typeof setTimeout>;
}

const loops = new Map<string, LoopVoice>();

/** The shared bus all station loops go through, so pause can mute them in one move. */
function getLoopBus(): GainNode | null {
  const g = getGraph();
  if (!g) return null;
  if (!loopBus) {
    loopBus = g.ctx.createGain();
    loopBus.gain.value = MIX.loops;
    loopBus.connect(g.sfx);
  }
  return loopBus;
}

/**
 * Start a seamless ambience loop for a station (no-op if it is already running or not loaded).
 * @param key - station id, used to stop it later
 * @param id - loop effect (must have a loop window in the manifest)
 */
export function startLoop(key: string, id: SfxId): void {
  const g = getGraph();
  const bus = getLoopBus();
  const info = SFX_FILES[id];
  const sound = getSound(info.file);
  if (!g || !bus || !sound || !info.loop || loops.has(key) || g.ctx.state !== 'running') return;
  try {
    const src = g.ctx.createBufferSource();
    src.buffer = sound.buffer;
    src.loop = true;
    src.loopStart = info.loop.start;
    src.loopEnd = info.loop.end;
    // Start each station at a different point so two grills never phase into one loud loop.
    const offset = info.loop.start + Math.random() * (info.loop.end - info.loop.start);
    const amp = g.ctx.createGain();
    amp.gain.value = 0;
    src.connect(amp).connect(bus);
    src.start(g.ctx.currentTime, offset);
    amp.gain.setValueAtTime(0, g.ctx.currentTime);
    amp.gain.linearRampToValueAtTime(1, g.ctx.currentTime + 0.25);
    // Safety net: if the stop event is ever missed, the loop still ends on its own.
    const timer = setTimeout(() => stopLoop(key), MIX.loopSafetySec * 1000);
    loops.set(key, { src, amp, timer });
  } catch {
    // Ignore: ambience is optional.
  }
}

/**
 * Fade out and stop a station loop, if one is running.
 * @param key - station id
 * @param fadeSec - fade length
 */
export function stopLoop(key: string, fadeSec = 0.15): void {
  const g = getGraph();
  const v = loops.get(key);
  if (!g || !v) return;
  loops.delete(key);
  clearTimeout(v.timer);
  try {
    rampTo(v.amp.gain, 0, fadeSec);
    v.src.stop(g.ctx.currentTime + fadeSec + 0.02);
  } catch {
    // Already stopped.
  }
}

/** Stop every station loop (level end, leaving the level). */
export function stopAllLoops(): void {
  for (const key of [...loops.keys()]) stopLoop(key);
}

/**
 * Mute or unmute all station loops (pause menu) without losing their state.
 * @param muted - true to silence
 */
export function setLoopsMuted(muted: boolean): void {
  const bus = getLoopBus();
  if (bus) rampTo(bus.gain, muted ? 0 : MIX.loops, 0.2);
}
