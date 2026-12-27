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
  it('migrates a version 1 save to version 4, keeping stars, scores and the sound choice', () => {
    expect(migrateProgress(V1_SAVE)).toEqual({
      version: 4,
      levels: V1_SAVE.levels,
      settings: { ...DEFAULT_SETTINGS, sound: false },
      // Levels already played count as seen so returning players are not interrupted.
      seenIntros: ['1', '2'],
      look: { skin: 'classic', hat: 'white' },
    });
  });

  it('migrates a version 2 save to version 4 with the classic chef', () => {
    const v2 = { version: 2, levels: {}, settings: { sound: true }, seenIntros: ['3'] };
    expect(migrateProgress(v2)).toEqual({ ...v2, version: 4, settings: DEFAULT_SETTINGS, look: { skin: 'classic', hat: 'white' } });
  });

  it('migrates a version 3 save to version 4, keeping the look and giving settings their defaults', () => {
    const v3 = { version: 3, levels: { '1': { stars: 2, best: 300 } }, settings: { sound: false }, seenIntros: ['1'], look: { skin: 'viking', hat: 'red' } };
    expect(migrateProgress(v3)).toEqual({ ...v3, version: 4, settings: { ...DEFAULT_SETTINGS, sound: false } });
    expect(migrateProgress({ ...v3, look: { skin: 'wizard', hat: 'red' } })).toBeNull();
  });

  it('passes a version 4 save through unchanged and rejects out-of-range settings', () => {
    const v4 = {
      version: 4,
      levels: {},
      settings: { sound: true, music: 40, sfx: 0, haptics: false, reduceMotion: 'on', quality: 'low' },
      seenIntros: [],
      look: { skin: 'classic', hat: 'white' },
    };
    expect(migrateProgress(v4)).toEqual(v4);
    expect(migrateProgress({ ...v4, settings: { ...v4.settings, music: 140 } })).toBeNull();
    expect(migrateProgress({ ...v4, settings: { ...v4.settings, quality: 'ultra' } })).toBeNull();
  });

  it('rejects corrupt or unknown saves', () => {
    expect(migrateProgress(null)).toBeNull();
    expect(migrateProgress({ version: 9, levels: {}, settings: { sound: true } })).toBeNull();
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
    expect(JSON.parse(storage.getItem(KEY)!)).toMatchObject({ version: 4, seenIntros: ['1', '2'], look: { skin: 'classic' }, settings: { sound: false, music: 100, quality: 'auto' } });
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

  it('resets only the tutorials when asked', () => {
    recordResult('1', 900, 2);
    markIntroSeen('1');
    resetTutorials();
    expect(loadProgress().seenIntros).toEqual([]);
    expect(loadProgress().levels['1']?.stars).toBe(2);
  });
});
