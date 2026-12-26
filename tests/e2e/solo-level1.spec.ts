import { expect, test } from '@playwright/test';
import { dismissIntro, tapStation } from './helpers';

test('solo level 1: play a burger from tap to serve', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await dismissIntro(page);
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });
  await page.screenshot({ path: 'test-results/01-start.png' });

  const state = () => page.evaluate(() => window.__loco!.host.state);
  // Taps wait in the host until the next engine tick, which can be slow in headless Chrome.
  // Idle means: nothing pending in the host, and nothing queued or walking in the engine.
  const settle = () =>
    page.waitForFunction(() => {
      const host = window.__loco!.host;
      const c = host.state.chefs[0]!;
      return host.pendingCount === 0 && c.queue.length === 0 && c.path.length === 0;
    });

  // Build the plate first so the patty is pulled right when it is done and can never burn
  // while this slow headless browser is still busy with the other steps.
  await tapStation(page, 'plates');
  await tapStation(page, 'counter-0'); // put the plate down
  await tapStation(page, 'crate-bun');
  await settle();
  await tapStation(page, 'counter-0'); // bun onto the plate
  await settle();
  await tapStation(page, 'crate-patty');
  await tapStation(page, 'grill-0');
  await settle();
  expect((await state()).stations['grill-0']!.thing).not.toBeNull();
  await page.screenshot({ path: 'test-results/02-cooking.png' });

  await page.waitForFunction(() => window.__loco!.host.state.stations['grill-0']!.progressTicks >= 5 * 20 + 1, null, { timeout: 15_000 });
  await tapStation(page, 'grill-0'); // pull the patty
  await tapStation(page, 'counter-0'); // add it to the plate
  await tapStation(page, 'counter-0'); // pick the plate up
  await settle();
  await page.waitForFunction(() => window.__loco!.host.state.tickets.length > 0, null, { timeout: 15_000 });
  await tapStation(page, 'hatch-1');
  await page.waitForFunction(() => window.__loco!.host.state.stats.served === 1, null, { timeout: 15_000 });
  await page.screenshot({ path: 'test-results/03-served.png' });

  expect((await state()).score).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
