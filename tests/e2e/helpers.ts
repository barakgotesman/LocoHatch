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

/**
 * From a fresh page load, go Home → map → level card → start, the way a player does. Opens every
 * level with the dev-only ?unlock=all switch so specs can start any level directly.
 * @param page - Playwright page
 * @param level - 1-based level number
 */
export async function openLevel(page: Page, level: number): Promise<void> {
  await page.goto('/?unlock=all');
  await page.getByRole('button', { name: 'Play' }).click();
  // The map is a lazy 3D chunk; its level buttons appear once it has loaded. They are visually
  // hidden (screen-reader list), so Playwright's click refuses them: fire the click directly.
  const pad = page.getByRole('button', { name: `Level ${level}`, exact: true });
  await pad.waitFor({ state: 'attached', timeout: 30_000 });
  await pad.dispatchEvent('click');
  // The start card appears when the truck reaches the pad (it snaps under reduced motion).
  await page.getByRole('button', { name: 'Start level' }).click({ timeout: 30_000 });
}
