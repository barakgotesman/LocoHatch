import { describe, expect, it } from 'vitest';
import { pickStationNearTap, TAP_PICK } from './tapPick';

// A row of 40 px stations on a 40 px grid, centres at x = 100, 140, 180.
const row = [100, 140, 180].map((cx, i) => ({ id: `s${i}`, cx, cy: 200, w: 40, h: 50 }));

describe('pickStationNearTap', () => {
  it('picks the station when the tap is on its edge but outside the drawn box', () => {
    // 40 px box: the visible edge is at +-20; the 44 px target reaches +-22 and slack 10 more.
    expect(pickStationNearTap({ x: 100 + 28, y: 200 }, [row[0]!])).toBe('s0');
  });

  it('leaves a tap on the free tile beside a station as a walk', () => {
    // One tile (40 px) from the centre is outside the 22 + 10 reach.
    expect(pickStationNearTap({ x: 100 + 40, y: 200 }, [row[0]!])).toBeNull();
  });

  it('never swallows a tap that is clearly far from every station', () => {
    expect(pickStationNearTap({ x: 400, y: 600 }, row)).toBeNull();
  });

  it('picks the nearest centre when two reaches overlap', () => {
    expect(pickStationNearTap({ x: 118, y: 200 }, row)).toBe('s0');
    expect(pickStationNearTap({ x: 122, y: 200 }, row)).toBe('s1');
  });

  it('grows tiny targets to the 44 px minimum', () => {
    const tiny = { id: 't', cx: 50, cy: 50, w: 10, h: 10 };
    expect(pickStationNearTap({ x: 50 + TAP_PICK.minTargetPx / 2, y: 50 }, [tiny])).toBe('t');
    expect(pickStationNearTap({ x: 50 + TAP_PICK.minTargetPx / 2 + TAP_PICK.slackPx + 1, y: 50 }, [tiny])).toBeNull();
  });

  it('returns null with no stations', () => {
    expect(pickStationNearTap({ x: 1, y: 1 }, [])).toBeNull();
  });
});
