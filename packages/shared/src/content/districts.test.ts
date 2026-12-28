import { describe, expect, it } from 'vitest';
import { CAMPAIGN_SLOT_COUNT, DISTRICTS, DISTRICT_LEVEL_IDS, districtOfLevel } from './districts.js';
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
