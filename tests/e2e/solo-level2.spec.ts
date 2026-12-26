import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Tap the pixel above a station or floor tile, like a real finger. */
async function tapTile(page: Page, x: number, y: number): Promise<void> {
  const p = await page.evaluate(([tx, ty]) => window.__loco!.project(tx!, ty!), [x, y] as const);
  await page.mouse.click(p.x, p.y);
}

test('solo level 2: chop lettuce on the board', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Level 2' }).click();
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });

  await tapTile(page, 0, 4); // lettuce crate
  await tapTile(page, 2, 8); // board-0: put it down and chop
  await page.waitForFunction(() => (window.__loco!.host.state.stations['board-0']!.progressTicks ?? 0) > 10, null, {
    timeout: 15_000,
  });
  await page.screenshot({ path: 'test-results/l2-01-chopping.png' });

  await page.waitForFunction(
    () => {
      const thing = window.__loco!.host.state.stations['board-0']!.thing;
      return thing?.kind === 'ingredient' && thing.item.chopped;
    },
    null,
    { timeout: 15_000 },
  );
  await page.screenshot({ path: 'test-results/l2-02-chopped.png' });
  expect(errors).toEqual([]);
});
