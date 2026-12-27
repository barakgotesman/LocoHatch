import { describe, expect, it } from 'vitest';
import { migratePostcardPrefs } from './postcardPrefs';

describe('postcard prefs migration', () => {
  it('keeps a valid version 1 blob', () => {
    expect(migratePostcardPrefs({ version: 1, frame: 'ticket' })).toEqual({ version: 1, frame: 'ticket' });
    expect(migratePostcardPrefs({ version: 1, frame: null })).toEqual({ version: 1, frame: null });
  });
  it('falls back to the defaults for corrupt, unknown-frame or future-version data', () => {
    const fallback = { version: 1, frame: null };
    expect(migratePostcardPrefs(null)).toEqual(fallback);
    expect(migratePostcardPrefs('x')).toEqual(fallback);
    expect(migratePostcardPrefs({ version: 1, frame: 'neon' })).toEqual(fallback);
    expect(migratePostcardPrefs({ version: 9, frame: 'stamp' })).toEqual(fallback);
  });
});
