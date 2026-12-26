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
 * Close the level intro tutorial if it is showing, so the countdown can start. Waits until the
 * play screen is up: either the intro's "Start level" button is visible or the host is ticking.
 * @param page - Playwright page that just started a level
 */
export async function dismissIntro(page: Page): Promise<void> {
  const start = page.getByRole('button', { name: 'Start level' });
  await page.waitForFunction(
    () => document.querySelector('[aria-label="Start level"]') !== null || window.__loco?.host.paused === false,
    null,
    { timeout: 15_000 },
  );
  if (await start.isVisible()) await start.click();
}
