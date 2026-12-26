import type { Page } from '@playwright/test';

/**
 * Tap the pixel above a station, found by id in the running level, like a real finger. Looking
 * stations up by id keeps the specs working when a level's layout changes.
 * @param page - Playwright page with a running game
 * @param stationId - station id from the level data
 */
export async function tapStation(page: Page, stationId: string): Promise<void> {
  const p = await page.evaluate((id) => {
    const debug = window.__loco!;
    const st = debug.host.level.stations.find((s) => s.id === id);
    if (!st) throw new Error(`no station ${id}`);
    return debug.project(st.pos.x, st.pos.y);
  }, stationId);
  await page.mouse.click(p.x, p.y);
}
