import { describe, expect, it } from 'vitest';
import type { ServerMessages } from '@loco/shared';
import { RemoteHost } from './remoteHost';

/** A stand-in party connection that lets a test push server messages. */
function fakeClient() {
  const handlers = new Map<string, ((p: unknown) => void)[]>();
  const client = {
    on: (event: string, fn: (p: unknown) => void) => {
      handlers.set(event, [...(handlers.get(event) ?? []), fn]);
      return () => {};
    },
    intent: () => {},
  };
  const emit = <E extends keyof ServerMessages>(event: E, payload: ServerMessages[E]): void => {
    for (const h of handlers.get(event) ?? []) h(payload);
  };
  return { client: client as unknown as ConstructorParameters<typeof RemoteHost>[0], emit };
}

describe('RemoteHost pause and intro hold', () => {
  const start = { levelId: '1', seed: 7, players: 2, countdownMs: 3000 };

  it('keeps the countdown frozen while the server holds for the intro, then runs it after game:go', () => {
    const f = fakeClient();
    const host = new RemoteHost(f.client, 1, { ...start, hold: true });
    host.update(1000);
    expect(host.countdownMs).toBe(3000);
    f.emit('game:go', { countdownMs: 3000 });
    host.update(1000);
    expect(host.countdownMs).toBe(2000);
  });

  it('tracks AFK seats from the server and reports the end of the hold', () => {
    const f = fakeClient();
    const host = new RemoteHost(f.client, 0, { ...start, hold: true });
    let went = 0;
    host.onGo = () => went++;
    expect(host.holding).toBe(true);
    f.emit('game:afk', { seat: 1, afk: true });
    expect([...host.afk]).toEqual([1]);
    f.emit('game:afk', { seat: 1, afk: false });
    expect(host.afk.size).toBe(0);
    f.emit('game:go', { countdownMs: 3000 });
    expect(host.holding).toBe(false);
    expect(went).toBe(1);
  });

  it('a server pause stops presentation time and taps, and reports the change', () => {
    const f = fakeClient();
    const host = new RemoteHost(f.client, 0, start);
    const seen: boolean[] = [];
    host.onServerPause = (p) => seen.push(p);
    f.emit('game:paused', { paused: true });
    host.update(1000);
    expect(host.countdownMs).toBe(3000);
    expect(host.running).toBe(false);
    f.emit('game:paused', { paused: false });
    host.update(1000);
    expect(host.countdownMs).toBe(2000);
    expect(seen).toEqual([true, false]);
  });
});
