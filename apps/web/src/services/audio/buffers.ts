/** A decoded sound plus where its audible content starts. */
export interface LoadedSound {
  buffer: AudioBuffer;
  /** Seconds of leading near-silence to skip (MP3 encoder delay on some decoders). */
  offset: number;
}

const pending = new Map<string, Promise<LoadedSound | null>>();
const ready = new Map<string, LoadedSound>();

/** Absolute URL of a file in public/audio, respecting the app's base path. */
function urlFor(file: string): string {
  return `${import.meta.env.BASE_URL}audio/${file}`;
}

/**
 * Decode audio data with both the promise and the callback form: old iOS Safari only supports
 * callbacks, modern browsers return a promise. Resolving twice is harmless.
 * @param ctx - audio context
 * @param data - encoded file bytes
 */
function decode(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      p?.then(resolve, reject);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('decode failed'));
    }
  });
}

/**
 * Find where the sound actually starts. MP3 decoders differ on whether they strip the encoder's
 * leading padding; skipping near-silence makes taps equally instant everywhere.
 * @param buffer - decoded audio
 */
function leadingSilence(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const limit = Math.min(data.length, Math.floor(buffer.sampleRate * 0.1));
  for (let i = 0; i < limit; i++) {
    if (Math.abs(data[i] ?? 0) > 0.002) {
      // Back off 1 ms so the attack itself is never clipped.
      return Math.max(0, i - buffer.sampleRate * 0.001) / buffer.sampleRate;
    }
  }
  return 0;
}

/**
 * Fetch and decode a file once; later calls share the same promise. Never rejects: a missing or
 * undecodable file resolves to null and the caller falls back to silence or synthesis.
 * @param ctx - audio context
 * @param file - file name inside public/audio
 * @param trim - skip leading silence (one-shots); loops use their manifest window instead
 */
export function loadSound(ctx: AudioContext, file: string, trim: boolean): Promise<LoadedSound | null> {
  const existing = pending.get(file);
  if (existing) return existing;
  const p = (async (): Promise<LoadedSound | null> => {
    try {
      const res = await fetch(urlFor(file));
      if (!res.ok) return null;
      const buffer = await decode(ctx, await res.arrayBuffer());
      const sound = { buffer, offset: trim ? leadingSilence(buffer) : 0 };
      ready.set(file, sound);
      return sound;
    } catch {
      return null;
    }
  })();
  pending.set(file, p);
  return p;
}

/**
 * The decoded sound if it has finished loading, else undefined. Synchronous, for instant playback.
 * @param file - file name inside public/audio
 */
export function getSound(file: string): LoadedSound | undefined {
  return ready.get(file);
}

/**
 * Load several files with limited concurrency, in order, so the first ones are usable early.
 * @param ctx - audio context
 * @param files - [file name, trim leading silence] pairs, most important first
 * @param concurrency - parallel downloads
 */
export async function loadAll(ctx: AudioContext, files: [string, boolean][], concurrency = 4): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < files.length) {
      const item = files[next++];
      if (item) await loadSound(ctx, item[0], item[1]);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
}
