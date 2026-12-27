import { describe, expect, it } from 'vitest';
import { LEVEL_ORDER } from './levels.js';
import type { PostcardFrameId } from './postcard.js';
import { POSTCARD_FRAME_IDS, POSTCARD_MAX_CHEFS, choosePoses, nextFrame, pickFrame, postcardAlt, postcardFileName, seedFromText, stampFor, stopName } from './postcard.js';

describe('postcard frames', () => {
  it('gives a perfect run the sunburst and other runs a frame by stop', () => {
    expect(pickFrame('1', 3, null)).toBe('sunburst');
    expect(pickFrame('1', 1, null)).toBe('stamp');
    expect(pickFrame('2', 2, null)).toBe('ticket');
  });
  it('honours the saved choice over the automatic one', () => {
    expect(pickFrame('1', 3, 'ticket')).toBe('ticket');
  });
  it('cycles through every frame and wraps', () => {
    let f: PostcardFrameId = POSTCARD_FRAME_IDS[0]!;
    const seen = new Set<string>();
    for (let i = 0; i < POSTCARD_FRAME_IDS.length; i++) {
      seen.add(f);
      f = nextFrame(f);
    }
    expect(seen.size).toBe(POSTCARD_FRAME_IDS.length);
    expect(f).toBe(POSTCARD_FRAME_IDS[0]);
  });
});

describe('chef poses', () => {
  it('is deterministic for the same seed, retake and count', () => {
    expect(choosePoses(42, 0, 3)).toEqual(choosePoses(42, 0, 3));
  });
  it('changes on retake', () => {
    expect(choosePoses(42, 1, 3)).not.toEqual(choosePoses(42, 0, 3));
  });
  it('gives one pose per chef, clamped to the party maximum', () => {
    expect(choosePoses(1, 0, 1)).toHaveLength(1);
    expect(choosePoses(1, 0, 9)).toHaveLength(POSTCARD_MAX_CHEFS);
    expect(choosePoses(1, 0, 0)).toHaveLength(1);
  });
  it('never stacks two chefs on the same spot', () => {
    for (let seed = 0; seed < 50; seed++) {
      const poses = choosePoses(seed, seed % 4, 4);
      const xs = poses.map((p) => p.x).sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(0.3);
    }
  });
});

describe('postcard text and stamp', () => {
  it('names the stop without the level title', () => {
    expect(stopName('1')).toBe('Office Park');
  });
  it('builds alt text from data only', () => {
    expect(postcardAlt('1', 3, 2)).toBe('Postcard of the Loco Hatch food truck at Office Park with 2 chefs and 3 of 3 stars.');
    expect(postcardAlt('1', 0, 1)).toContain('1 chef and 0 of 3 stars');
  });
  it('gives more stars a more elaborate stamp', () => {
    expect(stampFor('1', 0).shape).toBe('plain');
    expect(stampFor('1', 3).shape).toBe('burst');
  });
  it('works for every level and makes file names without personal data', () => {
    for (const id of LEVEL_ORDER) {
      expect(stopName(id).length).toBeGreaterThan(0);
      expect(postcardFileName(id)).toMatch(/^loco-hatch-stop-[a-z0-9]+\.png$/);
    }
    expect(seedFromText('1')).toBe(seedFromText('1'));
    expect(seedFromText('1')).not.toBe(seedFromText('2'));
  });
});
