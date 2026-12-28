import { describe, expect, it } from 'vitest';
import { fillFraction, markFractions, meterLabel } from './starProgress';

describe('markFractions', () => {
  it('puts the marks at their share of the top threshold', () => {
    expect(markFractions([500, 2000, 4400])).toEqual([500 / 4400, 2000 / 4400, 1]);
  });
  it('stacks marks when thresholds are equal and survives a zero top', () => {
    expect(markFractions([100, 100, 100])).toEqual([1, 1, 1]);
    expect(markFractions([0, 0, 0])).toEqual([1, 1, 1]);
  });
});

describe('fillFraction', () => {
  it('is proportional to the top threshold', () => {
    expect(fillFraction(0, [500, 2000, 4000])).toBe(0);
    expect(fillFraction(1000, [500, 2000, 4000])).toBe(0.25);
  });
  it('clamps past the third star and below zero', () => {
    expect(fillFraction(9999, [500, 2000, 4000])).toBe(1);
    expect(fillFraction(-5, [500, 2000, 4000])).toBe(0);
  });
  it('handles a zero top threshold', () => {
    expect(fillFraction(0, [0, 0, 0])).toBe(0);
    expect(fillFraction(10, [0, 0, 0])).toBe(1);
  });
});

describe('meterLabel', () => {
  it('names score and stars', () => {
    expect(meterLabel(1200, 2)).toBe('Score 1200, 2 of 3 stars');
  });
});
