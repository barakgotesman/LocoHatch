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
 * On the map screen, pick a level and start it, then wait for the play screen to be up. The map's
 * start card and the level intro's start button share the label "Start level", so this waits for
 * the game's dev hooks before anything else looks for that label again.
 * @param page - Playwright page showing the map
 * @param level - 1-based level number
 */
export async function pickLevelOnMap(page: Page, level: number): Promise<void> {
  // The map is a lazy 3D chunk; its level buttons appear once it has loaded. They are visually
  // hidden (screen-reader list), so Playwright's click refuses them: fire the click directly.
  const pad = page.getByRole('button', { name: `Level ${level}`, exact: true });
  await pad.waitFor({ state: 'attached', timeout: 30_000 });
  await pad.dispatchEvent('click');
  // The start card appears when the truck reaches the pad (it snaps under reduced motion).
  await page.getByRole('button', { name: 'Start level' }).click({ timeout: 30_000 });
  await page.waitForFunction(() => window.__loco !== undefined, null, { timeout: 30_000 });
}

/**
 * From a fresh page load, go Home → map → level, the way a player does, and close the level
 * intro if it shows. Opens every level with the dev-only ?unlock=all switch.
 * @param page - Playwright page
 * @param level - 1-based level number
 * @param options.keepIntro - leave the intro open (for specs that test it)
 */
export async function openLevel(page: Page, level: number, options: { keepIntro?: boolean } = {}): Promise<void> {
  await page.goto('/?unlock=all');
  await page.getByRole('button', { name: 'Play' }).click();
  await pickLevelOnMap(page, level);
  if (!options.keepIntro) await dismissIntro(page);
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
