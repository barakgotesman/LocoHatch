import { devices, expect, test } from '@playwright/test';
import { tapStation } from './helpers';

test('co-op: two phones create, join, start and each drive their own chef', async ({ browser }) => {
  // Two separate contexts, so each phone has its own saved player token.
  const phone = { ...devices['Pixel 7'], baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:5173', reducedMotion: 'reduce' as const };
  const a = await (await browser.newContext(phone)).newPage();
  const b = await (await browser.newContext(phone)).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) {
    page.on('pageerror', (e) => errors.push(e.message));
  }

  // Host: Home -> Together -> Create.
  await a.goto('/');
  await a.getByRole('button', { name: 'Together' }).click();
  await a.getByRole('button', { name: 'Create', exact: true }).click();
  const roomButton = a.getByRole('button', { name: /^Room [A-Z]{4}, share$/ });
  await expect(roomButton).toBeVisible({ timeout: 15_000 });
  const code = (await roomButton.getAttribute('aria-label'))!.match(/Room ([A-Z]{4})/)![1]!;

  // Guest: Together -> type the code -> Join -> pick a free colour -> Ready.
  await b.goto('/');
  await b.getByRole('button', { name: 'Together' }).click();
  await b.getByRole('button', { name: 'Blue' }).click();
  await b.getByLabel('Room code').fill(code);
  await b.getByRole('button', { name: 'Join' }).click();
  await b.getByRole('button', { name: 'Ready?' }).click();

  // Host starts once the guest is ready.
  const start = a.getByRole('button', { name: 'Start' });
  await expect(start).toBeEnabled({ timeout: 15_000 });
  await start.click();

  // Both phones reach a running game with two chefs, on different seats.
  for (const page of [a, b]) {
    await page.waitForFunction(() => window.__loco?.host.running === true, null, { timeout: 40_000 });
    expect(await page.evaluate(() => window.__loco!.host.state.chefs.length)).toBe(2);
  }
  const seats = await Promise.all([a, b].map((p) => p.evaluate(() => window.__loco!.host.seat)));
  expect([...seats].sort()).toEqual([0, 1]);

  // The guest taps a crate; the host's view shows the guest's chef (and only that chef) holding a bun.
  const guestSeat = seats[1]!;
  await tapStation(b, 'crate-bun');
  await a.waitForFunction((seat) => window.__loco!.host.state.chefs[seat]?.held !== null, guestSeat, { timeout: 30_000 });
  const held = await a.evaluate(() => window.__loco!.host.state.chefs.map((c) => c.held?.kind ?? null));
  expect(held.filter((h) => h !== null)).toHaveLength(1);
  await a.screenshot({ path: 'test-results/coop-host-view.png' });
  expect(errors).toEqual([]);
});
