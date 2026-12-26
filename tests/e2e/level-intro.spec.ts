import { expect, test } from '@playwright/test';

test('level intro: shows once before the countdown and can be rewatched from pause', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto('/');
  await page.getByRole('button', { name: 'Level 2' }).click();
  const dialog = page.getByRole('dialog', { name: 'How to play' });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/intro-l2-1-menu.png' });

  // The countdown is frozen while the intro is open.
  const countdown = () => page.evaluate(() => window.__loco!.host.countdownMs);
  expect(await countdown()).toBe(3000);

  await page.getByRole('button', { name: 'Next' }).click();
  await page.waitForTimeout(2600); // mid-loop: the hand has tapped the board and the chop bar is filling
  await page.screenshot({ path: 'test-results/intro-l2-2-board.png' });
  expect(await countdown()).toBe(3000);
  expect(await page.evaluate(() => window.__loco!.host.running)).toBe(false);

  await page.getByRole('button', { name: 'Start level' }).click();
  await expect(dialog).toBeHidden();
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });

  // Rewatch from the pause menu: the game stays paused and "Done" returns to the menu.
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(dialog).toBeVisible();
  const tick = await page.evaluate(() => window.__loco!.host.state.tick);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__loco!.host.state.tick)).toBe(tick);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: '▶ Resume' })).toBeVisible();

  // Seen once: a second visit to level 2 starts straight away.
  await page.getByRole('button', { name: '⌂ Home' }).click();
  await page.getByRole('button', { name: 'Level 2' }).click();
  await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 15_000 });
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test('level intro: level 4 fryer cards, animated and with reduced motion', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Level 4' }).click();
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/intro-l4-1-menu.png' });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/intro-l4-2-fryer.png' });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/intro-l4-3-fryer-reduced.png' });
});
