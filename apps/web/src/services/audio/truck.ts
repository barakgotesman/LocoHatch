import { getGraph } from './context';

/** Loudness of each part, 0 to 1 on the effects bus (kept low: it is atmosphere, not an alert). */
const ENGINE_GAIN = 0.2;
const ROAD_GAIN = 0.035;
const BRAKE_HISS_GAIN = 0.1;
const SQUEAL_GAIN = 0.018;
const HORN_GAIN = 0.06;

/** Engine pitch while rolling in and as it brakes (Hz), and how fast the chug is (Hz) at both ends. */
const ENGINE_HZ: [number, number] = [64, 34];
const CHUG_HZ: [number, number] = [17, 7];

/** One second of white noise, made once per audio context and reused. */
let noiseFor: { ctx: BaseAudioContext; buffer: AudioBuffer } | null = null;

/**
 * Shared white-noise buffer for the road rumble and the air brake.
 * @param ctx - the audio context
 * @returns a one second noise buffer
 */
function noise(ctx: BaseAudioContext): AudioBuffer {
  if (noiseFor?.ctx === ctx) return noiseFor.buffer;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noiseFor = { ctx, buffer };
  return buffer;
}

/**
 * The title screen's truck arriving, synthesized live (no sample file): an engine that chugs and
 * slows as it brakes, a low road rumble, a squeal and a puff of air brakes at the stop, then two
 * friendly beeps. It lasts `delaySec + driveSec` plus the beeps, to match the drive-in animation.
 * Does nothing until the browser has allowed audio (before the first tap), and never throws.
 * @param delaySec - seconds from now until the truck starts rolling
 * @param driveSec - seconds the truck rolls before it stops
 */
export function playTruckArrival(delaySec: number, driveSec: number): void {
  const g = getGraph();
  if (!g || g.ctx.state !== 'running') return;
  try {
    const { ctx } = g;
    const t0 = ctx.currentTime + delaySec;
    const tStop = t0 + driveSec;

    // Engine: two detuned saws through a low-pass, chugging by an LFO on the level.
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(ENGINE_GAIN, t0 + 0.3);
    env.gain.setValueAtTime(ENGINE_GAIN, tStop - 0.5);
    env.gain.exponentialRampToValueAtTime(0.0001, tStop + 0.25);
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(320, t0);
    lowpass.frequency.exponentialRampToValueAtTime(140, tStop);
    lowpass.Q.value = 1.5;
    const chug = ctx.createGain();
    chug.gain.value = 0.65;
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(CHUG_HZ[0], t0);
    lfo.frequency.exponentialRampToValueAtTime(CHUG_HZ[1], tStop);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.35;
    lfo.connect(lfoDepth).connect(chug.gain);
    for (const ratio of [1, 1.505]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(ENGINE_HZ[0] * ratio, t0);
      osc.frequency.exponentialRampToValueAtTime(ENGINE_HZ[1] * ratio, tStop);
      const level = ctx.createGain();
      level.gain.value = ratio === 1 ? 1 : 0.45;
      osc.connect(level).connect(lowpass);
      osc.start(t0);
      osc.stop(tStop + 0.3);
    }
    lowpass.connect(chug).connect(env).connect(g.sfx);
    lfo.start(t0);
    lfo.stop(tStop + 0.3);

    // Road rumble: band-passed noise that fades as the truck slows.
    const road = ctx.createBufferSource();
    road.buffer = noise(ctx);
    road.loop = true;
    const roadBand = ctx.createBiquadFilter();
    roadBand.type = 'bandpass';
    roadBand.frequency.value = 520;
    roadBand.Q.value = 0.7;
    const roadAmp = ctx.createGain();
    roadAmp.gain.setValueAtTime(0.0001, t0);
    roadAmp.gain.exponentialRampToValueAtTime(ROAD_GAIN, t0 + 0.4);
    roadAmp.gain.exponentialRampToValueAtTime(0.0001, tStop);
    road.connect(roadBand).connect(roadAmp).connect(g.sfx);
    road.start(t0);
    road.stop(tStop + 0.05);

    // Brakes: a short squeal as it slows, then the air-brake hiss as it stops.
    const squeal = ctx.createOscillator();
    squeal.type = 'sine';
    squeal.frequency.setValueAtTime(1900, tStop - 0.5);
    squeal.frequency.exponentialRampToValueAtTime(1150, tStop - 0.05);
    const squealAmp = ctx.createGain();
    squealAmp.gain.setValueAtTime(0.0001, tStop - 0.5);
    squealAmp.gain.exponentialRampToValueAtTime(SQUEAL_GAIN, tStop - 0.35);
    squealAmp.gain.exponentialRampToValueAtTime(0.0001, tStop - 0.03);
    squeal.connect(squealAmp).connect(g.sfx);
    squeal.start(tStop - 0.5);
    squeal.stop(tStop);

    const hiss = ctx.createBufferSource();
    hiss.buffer = noise(ctx);
    const hissHigh = ctx.createBiquadFilter();
    hissHigh.type = 'highpass';
    hissHigh.frequency.value = 2600;
    const hissAmp = ctx.createGain();
    hissAmp.gain.setValueAtTime(0.0001, tStop - 0.05);
    hissAmp.gain.exponentialRampToValueAtTime(BRAKE_HISS_GAIN, tStop + 0.02);
    hissAmp.gain.exponentialRampToValueAtTime(0.0001, tStop + 0.55);
    hiss.connect(hissHigh).connect(hissAmp).connect(g.sfx);
    hiss.start(tStop - 0.05);
    hiss.stop(tStop + 0.6);

    // Two friendly beeps (a major third apart) once it has stopped.
    [[392, 0.08], [494, 0.3]].forEach(([hz, after]) => {
      const start = tStop + (after ?? 0);
      const beep = ctx.createOscillator();
      beep.type = 'square';
      beep.frequency.value = hz ?? 392;
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 1700;
      const beepAmp = ctx.createGain();
      beepAmp.gain.setValueAtTime(0.0001, start);
      beepAmp.gain.exponentialRampToValueAtTime(HORN_GAIN, start + 0.02);
      beepAmp.gain.setValueAtTime(HORN_GAIN, start + 0.12);
      beepAmp.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
      beep.connect(soft).connect(beepAmp).connect(g.sfx);
      beep.start(start);
      beep.stop(start + 0.22);
    });
  } catch {
    // Sound is optional; a browser that refuses a node must not break the menu.
  }
}
