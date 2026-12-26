import { describe, expect, it } from 'vitest';
import { pickQuality } from './quality';

describe('pickQuality', () => {
  it('treats unknown hints as capable', () => {
    expect(pickQuality({})).toBe('high');
  });

  it('downgrades few cores or little memory', () => {
    expect(pickQuality({ cores: 4, memoryGb: 8 })).toBe('low');
    expect(pickQuality({ cores: 8, memoryGb: 2 })).toBe('low');
    expect(pickQuality({ cores: 8, memoryGb: 4 })).toBe('high');
  });
});
