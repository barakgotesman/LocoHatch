import { expect, test } from '@playwright/test';
import { dismissIntro, tapStation } from './helpers';

test('solo level 4: fries and a patty cook side by side', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Level 4' }).click();
  await dismissIntro(page);
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });

  await tapStation(page, 'crate-fries');
  await tapStation(page, 'fryer-0');
  await tapStation(page, 'crate-patty');
  await page.waitForFunction(() => window.__loco!.host.state.chefs[0]!.held?.kind === 'ingredient', null, { timeout: 15_000 });
  await tapStation(page, 'grill-1');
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
