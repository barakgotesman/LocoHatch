import { describe, expect, it } from 'vitest';
import { CAMPAIGN_SLOT_COUNT, DISTRICTS, DISTRICT_LEVEL_IDS, districtOfLevel } from './districts.js';
import { LEVEL_ENVS, getLevelEnv } from './envs.js';
import { LEVEL_ORDER } from './levels.js';
import { postcardAlt, stampFor, stopName } from './postcard.js';

describe('districts', () => {
  it('lay out the 20-level campaign as five districts of four', () => {
    expect(DISTRICTS).toHaveLength(5);
    expect(DISTRICTS.every((d) => d.levelIds.length === 4)).toBe(true);
    expect(CAMPAIGN_SLOT_COUNT).toBe(20);
    expect(DISTRICT_LEVEL_IDS).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));
  });

  it('list every level once, so a level belongs to exactly one district', () => {
    expect(new Set(DISTRICT_LEVEL_IDS).size).toBe(DISTRICT_LEVEL_IDS.length);
    for (const id of LEVEL_ORDER) expect(districtOfLevel(id), `level ${id} has no district`).toBeDefined();
  });

  it('have unique ids and names', () => {
    expect(new Set(DISTRICTS.map((d) => d.id)).size).toBe(DISTRICTS.length);
    expect(new Set(DISTRICTS.map((d) => d.name)).size).toBe(DISTRICTS.length);
  });

  it('name the postcard stop and emblem for every level of a district alike', () => {
    expect(stopName('5')).toBe('Gordon Beach');
    expect(stopName('9')).toBe('White City');
    expect(stampFor('9', 3).emblem).toBe('tower');
    expect(postcardAlt('5', 2, 1)).toContain('Gordon Beach');
  });
});

describe('level environments', () => {
  it('exist for every campaign id 1-20, so no shipped level falls back to level 1', () => {
    for (let n = 1; n <= 20; n++) {
      const id = String(n);
      expect(Object.hasOwn(LEVEL_ENVS, id), `level ${id} has no environment`).toBe(true);
      expect(LEVEL_ENVS[id]!.id).toBe(id);
      expect(getLevelEnv(id)).toBe(LEVEL_ENVS[id]);
    }
  });
  it('light the end of each district differently from its start', () => {
    expect(LEVEL_ENVS['8']!.sky).not.toBe(LEVEL_ENVS['7']!.sky);
    expect(LEVEL_ENVS['16']!.light.bulbIntensity).toBeGreaterThan(LEVEL_ENVS['13']!.light.bulbIntensity);
    expect(LEVEL_ENVS['20']!.light.bulbIntensity).toBeGreaterThan(LEVEL_ENVS['17']!.light.bulbIntensity);
  });
});
