import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hasSeenIntro, loadLook, loadProgress, markIntroSeen, migrateProgress, recordResult, resetProgress, resetTutorials, saveLook, saveSettings } from './progress';
import { DEFAULT_SETTINGS } from './settingsModel';

const KEY = 'lochatch.progress';

/** Minimal in-memory localStorage, because the web tests run in node. */
class MemoryStorage {
  private data = new Map<string, string>();
  /** @param key - storage key @returns the value or null */
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  /** @param key - storage key @param value - value to store */
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const V1_SAVE = { version: 1, levels: { '1': { stars: 3, best: 4800 }, '2': { stars: 1, best: 900 } }, settings: { sound: false } };

describe('progress migration', () => {
  it('migrates a version 1 save to version 5, keeping stars, scores and turning sound off into master 0', () => {
    expect(migrateProgress(V1_SAVE)).toEqual({
      version: 5,
      levels: V1_SAVE.levels,
      settings: { ...DEFAULT_SETTINGS, master: 0 },
      // Levels already played count as seen so returning players are not interrupted.
      seenIntros: ['1', '2'],
      look: { skin: 'classic', hat: 'white' },
    });
  });

  it('migrates a version 2 save to version 5 with the classic chef', () => {
    const v2 = { version: 2, levels: {}, settings: { sound: true }, seenIntros: ['3'] };
    expect(migrateProgress(v2)).toEqual({ ...v2, version: 5, settings: DEFAULT_SETTINGS, look: { skin: 'classic', hat: 'white' } });
  });

  it('migrates a version 3 save to version 5, keeping the look and giving settings their defaults', () => {
    const v3 = { version: 3, levels: { '1': { stars: 2, best: 300 } }, settings: { sound: false }, seenIntros: ['1'], look: { skin: 'viking', hat: 'red' } };
    expect(migrateProgress(v3)).toEqual({ ...v3, version: 5, settings: { ...DEFAULT_SETTINGS, master: 0 } });
    expect(migrateProgress({ ...v3, look: { skin: 'wizard', hat: 'red' } })).toBeNull();
  });

  const v4 = (sound: unknown) => ({
    version: 4,
    levels: { '1': { stars: 2, best: 300 } },
    settings: { sound, music: 40, sfx: 0, haptics: false, reduceMotion: 'on', quality: 'low' },
    seenIntros: ['1'],
    look: { skin: 'classic', hat: 'white' },
  });
  const V5_SETTINGS = { master: 100, music: 40, sfx: 0, haptics: false, reduceMotion: 'on', quality: 'low' };

  it('migrates a version 4 save with sound off to master 0 and keeps every other setting', () => {
    const { sound: _sound, ...rest } = v4(false).settings;
    expect(migrateProgress(v4(false))).toEqual({ ...v4(false), version: 5, settings: { ...rest, master: 0 } });
  });

  it('migrates a version 4 save with sound on to master 100', () => {
    expect(migrateProgress(v4(true))).toEqual({ ...v4(true), version: 5, settings: V5_SETTINGS });
  });

  it('falls back (null, so defaults) for a version 4 save with a corrupt sound value or out-of-range volume', () => {
    expect(migrateProgress(v4('loud'))).toBeNull();
    expect(migrateProgress({ ...v4(true), settings: { ...v4(true).settings, music: 140 } })).toBeNull();
  });

  it('passes a version 5 save through unchanged and rejects out-of-range or non-whole settings', () => {
    const v5 = { version: 5, levels: {}, settings: V5_SETTINGS, seenIntros: [], look: { skin: 'classic', hat: 'white' } };
    expect(migrateProgress(v5)).toEqual(v5);
    expect(migrateProgress({ ...v5, settings: { ...V5_SETTINGS, master: 140 } })).toBeNull();
    expect(migrateProgress({ ...v5, settings: { ...V5_SETTINGS, master: -5 } })).toBeNull();
    expect(migrateProgress({ ...v5, settings: { ...V5_SETTINGS, master: 33.5 } })).toBeNull();
    expect(migrateProgress({ ...v5, settings: { ...V5_SETTINGS, master: 'max' } })).toBeNull();
    expect(migrateProgress({ ...v5, settings: { ...V5_SETTINGS, quality: 'ultra' } })).toBeNull();
  });

  it('rejects corrupt or unknown saves', () => {
    expect(migrateProgress(null)).toBeNull();
    expect(migrateProgress({ version: 99, levels: {}, settings: { sound: true } })).toBeNull();
    expect(migrateProgress({ version: 1, levels: { '1': { stars: 7, best: 1 } }, settings: { sound: true } })).toBeNull();
  });
});

describe('progress storage', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    (globalThis as { localStorage?: unknown }).localStorage = storage;
  });
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('loads an old save with its stars intact and writes back the migrated shape', () => {
    storage.setItem(KEY, JSON.stringify(V1_SAVE));
    const progress = loadProgress();
    expect(progress.levels['1']).toEqual({ stars: 3, best: 4800 });
    expect(JSON.parse(storage.getItem(KEY)!)).toMatchObject({ version: 5, seenIntros: ['1', '2'], look: { skin: 'classic' }, settings: { master: 0, music: 100, quality: 'auto' } });
  });

  it('remembers seen intros once and keeps them across results', () => {
    expect(hasSeenIntro('2')).toBe(false);
    markIntroSeen('2');
    markIntroSeen('2');
    recordResult('2', 500, 1);
    expect(loadProgress().seenIntros).toEqual(['2']);
    expect(hasSeenIntro('2')).toBe(true);
  });

  it('saves the chosen look and keeps it across results', () => {
    expect(loadLook()).toEqual({ skin: 'classic', hat: 'white' });
    saveLook({ skin: 'pirate', hat: 'blue' });
    recordResult('1', 100, 1);
    expect(loadLook()).toEqual({ skin: 'pirate', hat: 'blue' });
  });

  it('saves settings without touching progress, and a reset keeps settings and the look', () => {
    recordResult('1', 900, 2);
    markIntroSeen('1');
    saveLook({ skin: 'pirate', hat: 'blue' });
    saveSettings({ music: 20, haptics: false });
    resetProgress();
    const after = loadProgress();
    expect(after.levels).toEqual({});
    expect(after.seenIntros).toEqual([]);
    expect(after.settings).toMatchObject({ music: 20, haptics: false });
    expect(after.look).toEqual({ skin: 'pirate', hat: 'blue' });
  });

  it('saves the master volume next to the other settings and loads unknown or corrupt storage as defaults', () => {
    saveSettings({ master: 35 });
    expect(loadProgress().settings).toMatchObject({ master: 35, music: 100 });
    storage.setItem(KEY, '{not json');
    expect(loadProgress().settings).toEqual(DEFAULT_SETTINGS);
  });

  it('resets only the tutorials when asked', () => {
    recordResult('1', 900, 2);
    markIntroSeen('1');
    resetTutorials();
    expect(loadProgress().seenIntros).toEqual([]);
    expect(loadProgress().levels['1']?.stars).toBe(2);
  });
});
