import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomView, ServerMessages } from '@loco/shared';
import { attach, browseLevel, closeParty, driveTruck, introDone, leaveParty, setAfk, setGamePaused, resetPartyForTests, setGameStartHandler, startLevel, suggestLevel } from './partyService';
import type { PartyTransport } from './partyService';
import { partyCounts, selectIsHost, usePartyStore } from './partyStore';

/** A stand-in for the socket: records what the party sends and lets a test play server messages. */
function fakeTransport() {
  const handlers = new Map<string, ((p: unknown) => void)[]>();
  let connection: (up: boolean) => void = () => {};
  const sent: [string, unknown?][] = [];
  const transport = {
    on: (event: string, fn: (p: unknown) => void) => {
      handlers.set(event, [...(handlers.get(event) ?? []), fn]);
      return () => handlers.set(event, (handlers.get(event) ?? []).filter((h) => h !== fn));
    },
    onConnection: (fn: (up: boolean) => void) => {
      connection = fn;
      return () => {};
    },
    intent: () => {},
    create: (...a: unknown[]) => sent.push(['create', a]),
    join: (...a: unknown[]) => sent.push(['join', a]),
    ready: (r: boolean) => sent.push(['ready', r]),
    color: (c: string) => sent.push(['color', c]),
    skin: (l: unknown) => sent.push(['skin', l]),
    start: (id: string) => sent.push(['start', id]),
    browse: (id: string | null) => sent.push(['browse', id]),
    drive: (at: number, id: string | null) => sent.push(['drive', [at, id]]),
    suggest: (id: string | null) => sent.push(['suggest', id]),
    pause: (p: boolean) => sent.push(['pause', p]),
    introDone: () => sent.push(['introDone']),
    afk: (a: boolean) => sent.push(['afk', a]),
    closeRoom: () => sent.push(['closeRoom']),
    leave: () => sent.push(['leave']),
    close: () => sent.push(['close']),
  } as unknown as PartyTransport;
  /** Deliver a server message. */
  const emit = <E extends keyof ServerMessages>(event: E, payload: ServerMessages[E]): void => {
    for (const h of handlers.get(event) ?? []) h(payload);
  };
  return { transport, sent, emit, connect: (up: boolean) => connection(up) };
}

/**
 * A room view with the given players.
 * @param hostSeat - who hosts
 * @param phase - lobby or playing
 */
function view(hostSeat = 0, phase: RoomView['phase'] = 'lobby'): RoomView {
  return {
    code: 'ABCD',
    hostSeat,
    phase,
    browsing: null,
    players: [
      { seat: 0, color: 'red', skin: 'classic', hat: 'white', ready: false, connected: true },
      { seat: 1, color: 'blue', skin: 'classic', hat: 'white', ready: true, connected: false },
    ],
  };
}

beforeEach(() => resetPartyForTests());

describe('party service', () => {
  it('keeps the party in the store and knows who hosts', () => {
    const f = fakeTransport();
    attach(f.transport);
    f.emit('room:joined', { code: 'ABCD', seat: 0 });
    f.emit('room:state', view(0));
    const s = usePartyStore.getState();
    expect(selectIsHost(s)).toBe(true);
    expect(partyCounts(s.room!)).toEqual({ seated: 2, online: 1 });
  });

  it('tells a promoted guest once, and not the player who created the party', () => {
    const f = fakeTransport();
    attach(f.transport);
    f.emit('room:joined', { code: 'ABCD', seat: 1 });
    f.emit('room:state', view(0));
    expect(usePartyStore.getState().notice).toBeNull();
    f.emit('room:state', view(1));
    expect(usePartyStore.getState().notice).toBe('youAreHost');
  });

  it('rejoins with the same seat after a drop and shows "rejoining" meanwhile', () => {
    const f = fakeTransport();
    attach(f.transport);
    f.emit('room:joined', { code: 'ABCD', seat: 1 });
    f.emit('room:state', view(0));
    f.connect(false);
    expect(usePartyStore.getState().rejoining).toBe(true);
    f.connect(true);
    expect(f.sent.at(-1)).toEqual(['join', ['ABCD', 'blue', { skin: 'classic', hat: 'white' }]]);
    f.emit('room:state', view(0));
    expect(usePartyStore.getState().rejoining).toBe(false);
  });

  it('clears the party when the host closes it or the server no longer knows it', () => {
    const f = fakeTransport();
    attach(f.transport);
    f.emit('room:joined', { code: 'ABCD', seat: 1 });
    f.emit('room:state', view(0));
    f.emit('room:closed', { reason: 'host' });
    expect(usePartyStore.getState()).toMatchObject({ room: null, seat: null, notice: 'closed' });

    const g = fakeTransport();
    attach(g.transport);
    g.emit('room:joined', { code: 'ABCD', seat: 1 });
    g.emit('room:state', view(0));
    g.emit('error', { code: 'roomNotFound' });
    expect(usePartyStore.getState()).toMatchObject({ room: null, notice: 'gone' });
  });

  it('hands game:start to the app, and starts a level only once per double tap', () => {
    const f = fakeTransport();
    attach(f.transport);
    const handler = vi.fn();
    setGameStartHandler(handler);
    f.emit('game:start', { levelId: '1', seed: 3, players: 2, countdownMs: 0 });
    expect(handler).toHaveBeenCalledOnce();

    expect(startLevel('2')).toBe(true);
    expect(startLevel('2')).toBe(false);
    expect(f.sent.filter(([e]) => e === 'start')).toHaveLength(1);
  });

  it('sends the level the host is looking at once per change, and not a stale null after starting', () => {
    const f = fakeTransport();
    attach(f.transport);
    browseLevel('1');
    browseLevel('1');
    browseLevel('2');
    expect(f.sent.filter(([e]) => e === 'browse')).toEqual([['browse', '1'], ['browse', '2']]);
    startLevel('2');
    browseLevel(null);
    expect(f.sent.filter(([e]) => e === 'browse')).toHaveLength(2);
  });

  it('leaving and closing tell the server and empty the store', () => {
    const f = fakeTransport();
    attach(f.transport);
    f.emit('room:joined', { code: 'ABCD', seat: 0 });
    f.emit('room:state', view(0));
    closeParty();
    expect(f.sent.map(([e]) => e)).toEqual(['closeRoom', 'close']);
    expect(usePartyStore.getState().room).toBeNull();

    const g = fakeTransport();
    attach(g.transport);
    g.emit('room:joined', { code: 'ABCD', seat: 1 });
    g.emit('room:state', view(0));
    leaveParty();
    expect(g.sent.map(([e]) => e)).toEqual(['leave', 'close']);
  });

  it('sends the truck once per new spot and a suggestion as an intent', () => {
    const f = fakeTransport();
    attach(f.transport);
    driveTruck({ at: 1, levelId: '2' });
    driveTruck({ at: 1, levelId: '2' });
    driveTruck({ at: 1.5, levelId: null });
    expect(f.sent.filter(([e]) => e === 'drive')).toEqual([['drive', [1, '2']], ['drive', [1.5, null]]]);
    suggestLevel('3');
    suggestLevel(null);
    expect(f.sent.filter(([e]) => e === 'suggest')).toEqual([['suggest', '3'], ['suggest', null]]);
  });

  it('forwards pause and intro-done as plain messages', () => {
    const f = fakeTransport();
    attach(f.transport);
    setGamePaused(true);
    setGamePaused(false);
    introDone();
    setAfk(true);
    expect(f.sent).toEqual([['pause', true], ['pause', false], ['introDone'], ['afk', true]]);
  });

  it('keeps the truck and suggestions from room:state in the store', () => {
    const f = fakeTransport();
    attach(f.transport);
    f.emit('room:joined', { code: 'ABCD', seat: 1 });
    f.emit('room:state', { ...view(0), truck: { at: 2, levelId: '3' }, suggestions: [{ seat: 1, levelId: '2' }] });
    expect(usePartyStore.getState().room).toMatchObject({ truck: { at: 2, levelId: '3' }, suggestions: [{ seat: 1, levelId: '2' }] });
  });
});
