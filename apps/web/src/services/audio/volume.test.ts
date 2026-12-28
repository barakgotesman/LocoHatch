import { describe, expect, it } from 'vitest';
import { MIX } from './mix';
import { busGain, clampPercent, getBusVolume, getMasterVolume, masterGain, percentToScale, setBusVolume, setMasterVolume } from './volume';

describe('volume mapping', () => {
  it('clamps to whole percents and survives garbage', () => {
    expect(clampPercent(-20)).toBe(0);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(42.6)).toBe(43);
    expect(clampPercent(Number.NaN)).toBe(100);
  });

  it('is silent at 0, unchanged at 100 and quieter than linear in between', () => {
    expect(percentToScale(0)).toBe(0);
    expect(percentToScale(100)).toBe(1);
    expect(percentToScale(50)).toBeCloseTo(0.25);
  });

  it('keeps the balanced mix at 100 percent and scales each bus on its own', () => {
    setBusVolume('music', 100);
    setBusVolume('sfx', 100);
    expect(busGain('music')).toBe(MIX.music);
    expect(busGain('sfx')).toBe(MIX.sfx);
    setBusVolume('music', 0);
    expect(busGain('music')).toBe(0);
    expect(busGain('sfx')).toBe(MIX.sfx);
    setBusVolume('sfx', 500);
    expect(getBusVolume('sfx')).toBe(100);
    setBusVolume('music', 100);
  });
});

describe('master volume', () => {
  it('leaves the balance untouched at 100, is silent at 0 and multiplies the bus level', () => {
    setMasterVolume(100);
    setBusVolume('sfx', 100);
    expect(masterGain()).toBe(1);
    expect(MIX.sfx * masterGain() * percentToScale(100)).toBe(busGain('sfx'));
    setMasterVolume(0);
    expect(masterGain()).toBe(0);
    setMasterVolume(50);
    setBusVolume('sfx', 50);
    expect(MIX.sfx * masterGain() * percentToScale(getBusVolume('sfx'))).toBeCloseTo(MIX.sfx * 0.0625);
    setMasterVolume(999);
    expect(getMasterVolume()).toBe(100);
    setBusVolume('sfx', 100);
  });
});
