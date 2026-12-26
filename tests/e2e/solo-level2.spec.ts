import { expect, test } from '@playwright/test';
import { dismissIntro, tapStation } from './helpers';

test('solo level 2: chop lettuce on the board', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Level 2' }).click();
  await dismissIntro(page);
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });

  await tapStation(page, 'crate-lettuce');
  await tapStation(page, 'board-0'); // put it down and chop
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
