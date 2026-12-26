import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Tap the pixel above a station or floor tile, like a real finger. */
async function tapTile(page: Page, x: number, y: number): Promise<void> {
  const p = await page.evaluate(([tx, ty]) => window.__loco!.project(tx!, ty!), [x, y] as const);
  await page.mouse.click(p.x, p.y);
}

test('solo level 4: fries and a patty cook side by side', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Level 4' }).click();
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });

  await tapTile(page, 0, 5); // fries crate
  await tapTile(page, 6, 4); // fryer-0
  await tapTile(page, 0, 2); // patty crate
  await page.waitForFunction(() => window.__loco!.host.state.chefs[0]!.held?.kind === 'ingredient', null, { timeout: 15_000 });
  await tapTile(page, 6, 2); // grill-1
  await page.waitForFunction(
    () => {
      const st = window.__loco!.host.state.stations;
      return st['fryer-0']!.thing !== null && st['grill-1']!.thing !== null;
    },
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/l4-01-two-timers.png' });
  expect(errors).toEqual([]);
});
