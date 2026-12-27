import { describe, expect, it } from 'vitest';
import { blinkOpen, createLife, restInput, restOut, stepLife } from './life';

/**
 * Run a chef for some seconds at 60 fps.
 * @param seed - chef seed
 * @param seconds - how long
 * @param tweak - change the input before each frame
 * @returns the per-frame outputs (copied)
 */
function run(seed: number, seconds: number, tweak: (i: ReturnType<typeof restInput>, t: number) => void = () => {}) {
  const s = createLife(seed);
  const i = restInput();
  const o = restOut();
  const frames: ReturnType<typeof restOut>[] = [];
  for (let t = 0; t < seconds * 1000; t += 16) {
    i.now = t;
    i.dtMs = 16;
    tweak(i, t);
    stepLife(s, i, o);
    frames.push({ ...o });
  }
  return frames;
}

describe('chef life', () => {
  it('blinks every 2 to 5 seconds, quickly', () => {
    const frames = run(3, 30);
    const closed = frames.map((f) => f.eyeOpen < 0.5);
    let blinks = 0;
    let last = -1;
    const gaps: number[] = [];
    closed.forEach((c, n) => {
      if (c && (n === 0 || !closed[n - 1])) {
        blinks++;
        if (last >= 0) gaps.push((n - last) * 16);
        last = n;
      }
    });
    expect(blinks).toBeGreaterThan(5);
    // Gaps are mostly 2-5 s; an occasional double blink is a short one.
    expect(gaps.filter((g) => g >= 1800 && g <= 5200).length).toBeGreaterThan(gaps.length / 2);
    expect(frames.filter((f) => f.eyeOpen < 0.5).length * 16).toBeLessThan(30000 * 0.1);
    expect(blinkOpen(-5)).toBe(1);
    expect(blinkOpen(70)).toBeLessThan(0.2);
    expect(blinkOpen(500)).toBe(1);
  });

  it('is deterministic per seed and differs between chefs', () => {
    const a = run(1, 10).map((f) => f.eyeOpen);
    const b = run(1, 10).map((f) => f.eyeOpen);
    const c = run(2, 10).map((f) => f.eyeOpen);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('glances around while idle but keeps the eyes and head within range', () => {
    const frames = run(5, 20);
    const xs = frames.map((f) => f.eyeX);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.01);
    for (const f of frames) {
      expect(Math.abs(f.eyeX)).toBeLessThanOrEqual(0.0321);
      expect(Math.abs(f.headYaw)).toBeLessThanOrEqual(1.7);
    }
  });

  it('under reduced motion only blinks and breathes very slowly', () => {
    const frames = run(4, 10, (i) => {
      i.reduced = true;
      i.moving = true;
      i.cheerAt = 100;
    });
    for (const f of frames) {
      expect(f.bodyY).toBe(0);
      expect(f.headYaw).toBe(0);
      expect(f.eyeX).toBe(0);
      expect(Math.abs(f.scaleY - 1)).toBeLessThan(0.01);
    }
    expect(frames.some((f) => f.eyeOpen < 0.5)).toBe(true);
  });

  it('hops when a dish is served and opens the eyes wide', () => {
    const frames = run(6, 2, (i, t) => {
      i.cheerAt = 500;
      void t;
    });
    const peak = Math.max(...frames.map((f) => f.bodyY));
    expect(peak).toBeGreaterThan(0.1);
    expect(Math.max(...frames.map((f) => f.eyeSize))).toBeGreaterThan(1.2);
    expect(frames.filter((f) => f.cheerStarted)).toHaveLength(1);
  });

  it('winces when something goes wrong: shake, squint, one sweat cue', () => {
    const frames = run(7, 2, (i) => {
      i.winceAt = 400;
    });
    expect(frames.filter((f) => f.winceStarted)).toHaveLength(1);
    expect(Math.min(...frames.map((f) => f.eyeOpen))).toBeLessThan(0.45);
    expect(Math.max(...frames.map((f) => Math.abs(f.twist)))).toBeGreaterThan(0.1);
  });

  it('hops at the start of a walk and settles when it stops', () => {
    const frames = run(8, 3, (i, t) => {
      i.moving = t > 1000 && t < 2000;
    });
    const start = frames.filter((_, n) => n * 16 > 1000 && n * 16 < 1200);
    expect(Math.max(...start.map((f) => f.bodyY))).toBeGreaterThan(0.04);
    const stop = frames.filter((_, n) => n * 16 > 2000 && n * 16 < 2340);
    expect(Math.min(...stop.map((f) => f.scaleY))).toBeLessThan(0.97);
  });

  it('runs idle acts only after standing still for a while, and never on low-end devices', () => {
    const idle = run(9, 40);
    expect(idle.slice(0, 200).every((f) => f.headPitch > -0.35)).toBe(true);
    const acts = run(9, 40).filter((f) => f.scaleY > 1.06 || f.headRoll > 0.2 || f.twist !== 0);
    expect(acts.length).toBeGreaterThan(0);
    const lite = run(9, 40, (i) => {
      i.lite = true;
    });
    expect(lite.every((f) => f.twist === 0)).toBe(true);
  });

  it('looks where it is told when something holds its attention', () => {
    const frames = run(10, 3, (i) => {
      i.attention = -1;
    });
    const last = frames.at(-1)!;
    expect(last.headYaw).toBeLessThan(-0.3);
    expect(last.eyeX).toBeLessThan(0);
  });
});
