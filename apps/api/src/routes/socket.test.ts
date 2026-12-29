import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import { CONTENT_VERSION } from '@loco/shared';
import type { GameState, ServerMessages } from '@loco/shared';
import { RoomService } from '../services/rooms.js';
import { registerSocketHandlers } from './socket.js';
import type { GameServer, SocketDeps } from './socket.js';

let url = '';
let stop: () => void = () => {};
let close: () => Promise<void> = async () => {};
const clients: ClientSocket[] = [];

/**
 * Start a test server.
 * @param extra - overrides for the socket deps (a fast clock, for example)
 */
async function boot(extra: Partial<SocketDeps> = {}): Promise<void> {
  const http = createServer();
  const io: GameServer = new Server(http);
  stop = registerSocketHandlers(io, {
    rooms: new RoomService({ now: Date.now, random: Math.random }),
    now: Date.now,
    seed: () => 7,
    countdownMs: 0,
    // Most tests start levels that have an intro; skip the hold unless a test asks for it.
    introHoldMs: 0,
    ...extra,
  });
  await new Promise<void>((resolve) => http.listen(0, resolve));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
  close = () => new Promise((resolve) => void io.close(() => resolve()));
}

beforeEach(boot);

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  stop();
  await close();
});

/** A connected test phone. */
async function phone(): Promise<ClientSocket> {
  const c = connect(url, { transports: ['websocket'], forceNew: true });
  clients.push(c);
  await new Promise<void>((resolve) => c.on('connect', resolve));
  return c;
}

/**
 * Wait for the next server message of a type that passes a check.
 * @param c - the phone
 * @param event - server event name
 * @param check - optional filter
 */
function next<E extends keyof ServerMessages>(c: ClientSocket, event: E, check: (p: ServerMessages[E]) => boolean = () => true) {
  return new Promise<ServerMessages[E]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), 4000);
    // Socket.IO's generic listener typing does not accept a generic event name; go through a
    // plain signature and cast the payload to the shared protocol type.
    const raw = c as unknown as { on(e: string, f: (p: unknown) => void): void; off(e: string, f: (p: unknown) => void): void };
    const handler = (payload: unknown) => {
      const p = payload as ServerMessages[E];
      if (!check(p)) return;
      clearTimeout(timer);
      raw.off(event, handler);
      resolve(p);
    };
    raw.on(event, handler);
  });
}

describe('co-op over real sockets', () => {
  it('skins travel with each player: lobby updates, rejected ids, and game:start looks', async () => {
    const a = await phone();
    const b = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa', skin: 'pirate', hat: 'blue' });
    const { code } = await created;
    b.emit('room:join', { code, color: 'blue', token: 'token-bbbb' });
    // An older client sends no skin: the classic chef with its own hat colour.
    const both = await next(a, 'room:state', (r) => r.players.length === 2);
    expect(both.players.map((p) => [p.skin, p.hat])).toEqual([['pirate', 'blue'], ['classic', 'white']]);

    b.emit('room:skin', { skin: 'viking', hat: 'purple' });
    const changed = await next(a, 'room:state', (r) => r.players[1]?.skin === 'viking');
    expect(changed.players[1]?.hat).toBe('purple');

    // Unknown skins and hat colours are refused and change nothing.
    const bad = next(b, 'error');
    (b as unknown as { emit(e: string, p: unknown): void }).emit('room:skin', { skin: 'wizard' });
    expect(await bad).toEqual({ code: 'invalid' });

    b.emit('room:ready', { ready: true });
    await next(a, 'room:state', (r) => r.players[1]?.ready === true);
    const started = next(a, 'game:start');
    a.emit('room:start', { levelId: '1' });
    expect((await started).looks).toEqual([
      { color: 'red', skin: 'pirate', hat: 'blue' },
      { color: 'blue', skin: 'viking', hat: 'purple' },
    ]);
  });

  it('two phones create, join, start and play; each drives only its own chef', async () => {
    const a = await phone();
    const b = await phone();

    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    const { code, seat: seatA } = await created;
    expect(seatA).toBe(0);

    const joined = next(b, 'room:joined');
    b.emit('room:join', { code: code.toLowerCase(), color: 'blue', token: 'token-bbbb' });
    expect((await joined).seat).toBe(1);

    const started = next(b, 'game:start');
    a.emit('room:start', { levelId: '1' });
    expect(await started).toMatchObject({ levelId: '1', players: 2, seed: 7 });

    // Phone B tries to act for chef 0; the server strips that and moves chef 1.
    b.emit('game:intent', { type: 'tapStation', stationId: 'crate-bun', chef: 0 });
    const snap = await next(b, 'game:snapshot', (s) => (s.state as GameState).chefs[1]?.held !== null);
    const state = snap.state as GameState;
    expect(state.chefs[1]!.held).toMatchObject({ kind: 'ingredient', item: { id: 'bun' } });
    expect(state.chefs[0]!.held).toBeNull();
  });

  it('refuses a phone built from other content, and lets older phones (no version) in', async () => {
    const stale = await phone();
    const staleError = next(stale, 'error');
    stale.emit('room:create', { color: 'red', token: 'token-stale', contentVersion: CONTENT_VERSION + 1 });
    expect((await staleError).code).toBe('contentMismatch');

    const old = await phone();
    const oldJoined = next(old, 'room:joined');
    old.emit('room:create', { color: 'red', token: 'token-old1' });
    expect((await oldJoined).seat).toBe(0);

    const current = await phone();
    const joined = next(current, 'room:joined');
    current.emit('room:create', { color: 'blue', token: 'token-curr', contentVersion: CONTENT_VERSION });
    expect((await joined).seat).toBe(0);
  });

  it('answers garbage with an error instead of crashing', async () => {
    const a = await phone();
    const err = next(a, 'error');
    a.emit('room:join', { code: 'nope', color: 'pink' });
    expect(await err).toEqual({ code: 'invalid' });
    const err2 = next(a, 'error');
    a.emit('game:intent', { type: 'tapStation', stationId: 'grill-0' });
    expect(await err2).toEqual({ code: 'notInRoom' });
  });

  it('a phone that drops mid-game rejoins with its token and gets the game back', async () => {
    const a = await phone();
    const b = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    const { code } = await created;
    const joined = next(b, 'room:joined');
    b.emit('room:join', { code, color: 'blue', token: 'token-bbbb' });
    await joined;
    b.emit('room:ready', { ready: true });
    await next(a, 'room:state', (r) => r.players[1]?.ready === true);
    a.emit('room:start', { levelId: '1' });
    await next(b, 'game:start');

    b.disconnect();
    await next(a, 'room:state', (r) => r.players[1]?.connected === false);
    const b2 = await phone();
    const back = next(b2, 'game:start');
    const seat = next(b2, 'room:joined');
    b2.emit('room:join', { code, color: 'green', token: 'token-bbbb' });
    expect((await seat).seat).toBe(1);
    expect(await back).toMatchObject({ levelId: '1', players: 2 });
  });

  /** Two phones in a room, the host (a) and a guest (b), ready to start. */
  async function party() {
    const a = await phone();
    const b = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    const { code } = await created;
    const joined = next(b, 'room:joined');
    b.emit('room:join', { code, color: 'blue', token: 'token-bbbb' });
    await joined;
    return { a, b, code };
  }

  it('only the host pauses; a pause freezes snapshots for everyone and a resume restarts them', async () => {
    const { a, b } = await party();
    const started = next(b, 'game:start');
    a.emit('room:start', { levelId: '1' });
    await started;
    await next(b, 'game:snapshot');

    // A guest cannot pause.
    const denied = next(b, 'error');
    b.emit('game:pause', { paused: true });
    expect(await denied).toEqual({ code: 'notHost' });

    const pausedA = next(a, 'game:paused');
    const pausedB = next(b, 'game:paused');
    a.emit('game:pause', { paused: true });
    expect(await pausedA).toEqual({ paused: true });
    expect(await pausedB).toEqual({ paused: true });

    // Let any snapshot already in flight land, then nothing new may arrive while paused.
    await new Promise((r) => setTimeout(r, 150));
    let ticks = 0;
    const count = () => ticks++;
    b.on('game:snapshot', count);
    await new Promise((r) => setTimeout(r, 400));
    expect(ticks).toBe(0);

    const resumed = next(b, 'game:paused');
    a.emit('game:pause', { paused: false });
    expect(await resumed).toEqual({ paused: false });
    await next(b, 'game:snapshot');
    b.off('game:snapshot', count);
  });

  it('afk is broadcast without pausing, replayed to a rejoiner, and cleared on disconnect', async () => {
    const { a, b, code } = await party();
    const started = next(b, 'game:start');
    a.emit('room:start', { levelId: '1' });
    await started;

    const seen = next(a, 'game:afk');
    b.emit('game:afk', { afk: true });
    expect(await seen).toEqual({ seat: 1, afk: true });
    // The game keeps running for everyone while a lesson is open.
    const t0 = (await next(a, 'game:snapshot')).tick;
    expect((await next(a, 'game:snapshot', (s) => s.tick > t0)).tick).toBeGreaterThan(t0);

    // Garbage is refused.
    const bad = next(b, 'error');
    (b as unknown as { emit(e: string, p: unknown): void }).emit('game:afk', { afk: 'yes' });
    expect(await bad).toEqual({ code: 'invalid' });

    // A dropped phone's bubble comes down.
    const cleared = next(a, 'game:afk', (p) => !p.afk);
    b.disconnect();
    expect(await cleared).toEqual({ seat: 1, afk: false });

    // A guest who comes back is told about the host's bubble.
    a.emit('game:afk', { afk: true });
    await next(a, 'game:afk', (p) => p.afk);
    const b2 = await phone();
    const replay = next(b2, 'game:afk');
    b2.emit('room:join', { code, color: 'green', token: 'token-bbbb' });
    expect(await replay).toEqual({ seat: 0, afk: true });
  });

  it('holds the level until every player closed the intro, then sends game:go', async () => {
    await close();
    stop();
    await boot({ introHoldMs: 60_000, countdownMs: 50 });
    const { a, b } = await party();
    const started = next(b, 'game:start');
    a.emit('room:start', { levelId: '1' });
    expect(await started).toMatchObject({ levelId: '1', hold: true });

    // No game clock while the intro is open.
    let snaps = 0;
    const count = () => snaps++;
    a.on('game:snapshot', count);
    await new Promise((r) => setTimeout(r, 300));
    expect(snaps).toBe(0);

    // One player done is not enough.
    a.emit('game:introDone', {});
    await new Promise((r) => setTimeout(r, 150));
    expect(snaps).toBe(0);

    const go = next(a, 'game:go');
    b.emit('game:introDone', {});
    expect(await go).toEqual({ countdownMs: 50 });
    await next(a, 'game:snapshot');
    a.off('game:snapshot', count);
  });

  it('rejects inherited object keys as level ids and stays up', async () => {
    const a = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    await created;
    for (const levelId of ['constructor', '__proto__', 'toString']) {
      const error = next(a, 'error');
      a.emit('room:start', { levelId });
      expect(await error).toEqual({ code: 'unknownLevel' });
    }
  });

  it('a mistyped code leaves the phone in its room; a host leaving closes the party for everyone', async () => {
    const a = await phone();
    const b = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    const { code } = await created;
    const joined = next(b, 'room:joined');
    b.emit('room:join', { code, color: 'blue', token: 'token-bbbb' });
    await joined;

    const wrong = next(b, 'error');
    b.emit('room:join', { code: code === 'ZZZZ' ? 'YYYY' : 'ZZZZ', color: 'blue', token: 'token-bbbb' });
    expect(await wrong).toEqual({ code: 'roomNotFound' });

    // Still subscribed: the host leaving is the same as closing, and reaches b as a closed room.
    const closed = next(b, 'room:closed');
    a.emit('room:leave', {});
    expect(await closed).toEqual({ reason: 'host' });
  });

  it('host drives the truck for everyone, guests suggest, a late joiner sees both, and a start clears suggestions', async () => {
    const a = await phone();
    const b = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    const { code } = await created;
    b.emit('room:join', { code, color: 'blue', token: 'token-bbbb' });
    await next(a, 'room:state', (r) => r.players.length === 2);

    // A guest cannot drive; the host can, and the guest sees the truck move.
    const notHost = next(b, 'error');
    b.emit('room:drive', { at: 1, levelId: null });
    expect(await notHost).toEqual({ code: 'notHost' });
    const moved = next(b, 'room:state', (r) => r.truck?.levelId === '2');
    a.emit('room:drive', { at: 0, levelId: '2' });
    expect((await moved).truck).toEqual({ at: 1, levelId: '2' });

    // A guest suggests; the host sees who. The host cannot suggest.
    const suggested = next(a, 'room:state', (r) => (r.suggestions?.length ?? 0) === 1);
    b.emit('room:suggest', { levelId: '3' });
    expect((await suggested).suggestions).toEqual([{ seat: 1, levelId: '3' }]);
    const notGuest = next(a, 'error');
    a.emit('room:suggest', { levelId: '3' });
    expect(await notGuest).toEqual({ code: 'notGuest' });

    // Garbage never reaches the room.
    const bad = next(a, 'error');
    (a as unknown as { emit(e: string, p: unknown): void }).emit('room:drive', { at: 'far', levelId: null });
    expect(await bad).toEqual({ code: 'invalid' });
    const unknown = next(a, 'error');
    a.emit('room:drive', { at: 0, levelId: 'constructor' });
    expect(await unknown).toEqual({ code: 'unknownLevel' });

    // A third phone joining late gets the truck and the suggestions in its first room:state.
    const c = await phone();
    const first = next(c, 'room:state');
    c.emit('room:join', { code, color: 'green', token: 'token-cccc' });
    expect(await first).toMatchObject({ truck: { at: 1, levelId: '2' }, suggestions: [{ seat: 1, levelId: '3' }] });

    // Starting a level clears the suggestions.
    const started = next(b, 'room:state', (r) => r.phase === 'playing');
    a.emit('room:start', { levelId: '2' });
    expect((await started).suggestions).toEqual([]);
  });

  it('rate-limits map messages separately from the general budget', async () => {
    // A frozen clock: no tokens ever refill, so the burst allowance is the whole budget.
    stop();
    await close();
    await boot({ now: () => 1_000 });
    const a = await phone();
    const created = next(a, 'room:joined');
    a.emit('room:create', { color: 'red', token: 'token-aaaa' });
    await created;
    const errors: string[] = [];
    (a as unknown as { on(e: string, f: (p: { code: string }) => void): void }).on('error', (e) => errors.push(e.code));
    for (let i = 0; i < 10; i++) a.emit('room:drive', { at: 0, levelId: '1' });
    await new Promise((r) => setTimeout(r, 300));
    expect(errors).toEqual(['rateLimited', 'rateLimited']);
  });
});
