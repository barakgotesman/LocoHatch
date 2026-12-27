import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import type { Socket as ClientSocket } from 'socket.io-client';
import type { GameState, ServerMessages } from '@loco/shared';
import { RoomService } from '../services/rooms.js';
import { registerSocketHandlers } from './socket.js';
import type { GameServer } from './socket.js';

let url = '';
let stop: () => void = () => {};
let close: () => Promise<void> = async () => {};
const clients: ClientSocket[] = [];

beforeEach(async () => {
  const http = createServer();
  const io: GameServer = new Server(http);
  stop = registerSocketHandlers(io, {
    rooms: new RoomService({ now: Date.now, random: Math.random }),
    now: Date.now,
    seed: () => 7,
    countdownMs: 0,
  });
  await new Promise<void>((resolve) => http.listen(0, resolve));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
  close = () => new Promise((resolve) => void io.close(() => resolve()));
});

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

    const notReady = next(a, 'error');
    a.emit('room:start', { levelId: '1' });
    expect(await notReady).toEqual({ code: 'notReady' });

    b.emit('room:ready', { ready: true });
    await next(a, 'room:state', (r) => r.players[1]?.ready === true);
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

  it('a mistyped code leaves the phone in its room; a host leaving promotes the guest', async () => {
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

    // Still subscribed: the host leaving reaches b, with its new seat.
    const reseated = next(b, 'room:joined', (j) => j.seat === 0);
    a.emit('room:leave', {});
    expect(await reseated).toEqual({ code, seat: 0 });
  });
});
