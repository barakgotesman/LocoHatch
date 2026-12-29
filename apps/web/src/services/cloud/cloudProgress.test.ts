import { describe, expect, it } from 'vitest';
import { mergeCloud, parseCloudDoc } from './cloudProgress';

const LOOK = { skin: 'classic', hat: 'white' } as const;

describe('mergeCloud', () => {
  it('keeps the higher stars and best score from either side, per level', () => {
    const merged = mergeCloud(
      { levels: { '1': { stars: 3, best: 100 }, '2': { stars: 1, best: 500 } }, look: LOOK },
      { levels: { '1': { stars: 2, best: 900 }, '3': { stars: 1, best: 50 } }, look: { skin: 'pirate', hat: 'red' } },
    );
    expect(merged.levels).toEqual({ '1': { stars: 3, best: 900 }, '2': { stars: 1, best: 500 }, '3': { stars: 1, best: 50 } });
  });

  it('takes the account look when the cloud has one, and the device look on a first sign-in', () => {
    expect(mergeCloud({ levels: {}, look: LOOK }, { levels: {}, look: { skin: 'pirate', hat: 'red' } }).look).toEqual({ skin: 'pirate', hat: 'red' });
    expect(mergeCloud({ levels: {}, look: { skin: 'viking', hat: 'blue' } }, null).look).toEqual({ skin: 'viking', hat: 'blue' });
  });

  it('is idempotent: merging the result again changes nothing', () => {
    const once = mergeCloud({ levels: { '1': { stars: 2, best: 10 } }, look: LOOK }, { levels: { '1': { stars: 1, best: 20 } }, look: LOOK });
    expect(mergeCloud({ levels: once.levels, look: once.look }, once)).toEqual(once);
  });
});

describe('parseCloudDoc', () => {
  it('rejects a foreign or corrupt document', () => {
    expect(parseCloudDoc({ levels: { '1': { stars: 9, best: 1 } }, look: LOOK })).toBeNull();
    expect(parseCloudDoc({ levels: {}, look: { skin: 'nope', hat: 'white' } })).toBeNull();
    expect(parseCloudDoc(null)).toBeNull();
  });
});
