import { describe, expect, it } from 'vitest';
import { HOST_GRACE_MS, RECONNECT_WINDOW_MS, RoomService } from './rooms.js';

/** A service with a controllable clock and a fixed random sequence. */
function setup(randoms: number[] = [0.1, 0.2, 0.3, 0.4]) {
  const clock = { t: 1_000 };
  let i = 0;
  const svc = new RoomService({ now: () => clock.t, random: () => randoms[i++ % randoms.length]! });
  return { svc, clock };
}

/** Create a room as socket "a" and return its code. */
function hosted(svc: RoomService): string {
  const r = svc.create('a', 'token-aaaa', 'red');
  if (!r.ok) throw new Error(r.code);
  return r.room.code;
}

describe('rooms', () => {
  it('seats players with a skin, defaults safely, and lets skins repeat', () => {
    const { svc } = setup();
    const a = svc.create('a', 'token-aaaa', 'red', { skin: 'robot', hat: 'green' });
    if (!a.ok) throw new Error(a.code);
    const b = svc.join(a.room.code, 'b', 'token-bbbb', 'blue');
    expect(b.ok).toBe(true);
    expect(svc.view(a.room).players.map((p) => [p.skin, p.hat])).toEqual([['robot', 'green'], ['classic', 'white']]);
    // Skin without a hat takes the skin's own default; two players may share a skin.
    expect(svc.setSkin('b', 'robot')).toMatchObject({ ok: true });
    expect(svc.view(a.room).players[1]).toMatchObject({ skin: 'robot', hat: 'yellow' });
    expect(svc.looks(a.room)).toEqual([
      { color: 'red', skin: 'robot', hat: 'green' },
      { color: 'blue', skin: 'robot', hat: 'yellow' },
    ]);
  });

  it('only changes skin in the lobby, and only for seated sockets', () => {
    const { svc } = setup();
    expect(svc.setSkin('ghost', 'pirate')).toEqual({ ok: false, code: 'notInRoom' });
    const code = hosted(svc);
    svc.setReady('a', true);
    svc.start('a');
    expect(svc.store.get(code)?.phase).toBe('playing');
    expect(svc.setSkin('a', 'pirate')).toEqual({ ok: false, code: 'alreadyPlaying' });
  });

  it('creates a 4-letter code from the safe alphabet with the creator as host', () => {
    const { svc } = setup();
    const r = svc.create('a', 'token-aaaa', 'red');
    expect(r.ok && r.room.code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(r.ok && svc.view(r.room)).toMatchObject({ hostSeat: 0, phase: 'lobby', players: [{ seat: 0, color: 'red', connected: true }] });
  });

  it('draws again when a code is taken', () => {
    const { svc } = setup([0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5]);
    const first = svc.create('a', 'token-aaaa', 'red');
    const second = svc.create('b', 'token-bbbb', 'red');
    expect(first.ok && second.ok && first.room.code !== second.room.code).toBe(true);
  });

  it('joins by code, refuses full rooms and unknown codes', () => {
    const { svc } = setup();
    const code = hosted(svc);
    expect(svc.join('ZZZZ', 'b', 'token-bbbb', 'blue')).toEqual({ ok: false, code: 'roomNotFound' });
    expect(svc.join(code, 'b', 'token-bbbb', 'blue')).toMatchObject({ ok: true, seat: 1 });
    svc.join(code, 'c', 'token-cccc', 'green');
    svc.join(code, 'd', 'token-dddd', 'yellow');
    expect(svc.join(code, 'e', 'token-eeee', 'yellow')).toMatchObject({ ok: false });
  });

  it('gives a joining guest the first free colour when the wanted one is taken', () => {
    const { svc } = setup();
    const code = hosted(svc);
    // The host is red; the client asks for red by default, since nobody chooses before joining.
    const guest = svc.join(code, 'b', 'token-bbbb', 'red');
    expect(guest.ok && guest.room.players[guest.seat]?.color).toBe('blue');
    const third = svc.join(code, 'c', 'token-cccc', 'red');
    expect(third.ok && third.room.players[third.seat]?.color).toBe('green');
  });

  it('only the host starts; guests being ready is optional', () => {
    const { svc } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    expect(svc.start('b')).toEqual({ ok: false, code: 'notHost' });
    expect(svc.start('a')).toMatchObject({ ok: true });
    expect(svc.start('a')).toEqual({ ok: false, code: 'alreadyPlaying' });
    expect(svc.join(code, 'c', 'token-cccc', 'green')).toEqual({ ok: false, code: 'alreadyPlaying' });
  });

  it('browse is host only, lobby only, and cleared when the game starts', () => {
    const { svc } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    expect(svc.browse('b', '2')).toEqual({ ok: false, code: 'notHost' });
    expect(svc.browse('a', '2')).toMatchObject({ ok: true });
    expect(svc.view(svc.store.get(code)!).browsing).toBe('2');
    svc.start('a');
    expect(svc.view(svc.store.get(code)!).browsing).toBeNull();
    expect(svc.browse('a', '1')).toEqual({ ok: false, code: 'alreadyPlaying' });
  });

  it('only the host closes the party, which deletes the room', () => {
    const { svc } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    expect(svc.close('b')).toEqual({ ok: false, code: 'notHost' });
    expect(svc.close('a')).toMatchObject({ ok: true });
    expect(svc.store.get(code)).toBeUndefined();
    expect(svc.find('b')).toBeNull();
  });

  it('returns to the lobby after a game and can play again with the same room', () => {
    const { svc } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.setReady('b', true);
    svc.start('a');
    const room = svc.endGame(code)!;
    expect(room.phase).toBe('lobby');
    expect(room.players.every((p) => !p.ready)).toBe(true);
    expect(svc.start('a')).toMatchObject({ ok: true });
  });

  it('promotes a connected player when the host leaves a game, and frees expired seats at game end', () => {
    const { svc, clock } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.join(code, 'c', 'token-cccc', 'green');
    svc.start('a');
    svc.leave('a');
    expect(svc.store.get(code)!.hostSeat).toBe(1);
    svc.disconnect('c');
    clock.t += RECONNECT_WINDOW_MS;
    const room = svc.endGame(code)!;
    // Both away seats expired and were freed; only blue remains, and hosts.
    expect(room.players.map((p) => p.color)).toEqual(['blue']);
    expect(room.hostSeat).toBe(0);
  });

  it('promotes a guest when the host stays offline past the grace period, not before', () => {
    const { svc, clock } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.disconnect('a');
    clock.t += HOST_GRACE_MS - 1;
    expect(svc.sweep().changed).toEqual([]);
    expect(svc.store.get(code)!.hostSeat).toBe(0);
    clock.t += 1;
    expect(svc.sweep().changed).toEqual([code]);
    expect(svc.store.get(code)!.hostSeat).toBe(1);
    // The old host comes back as a guest and cannot start.
    expect(svc.join(code, 'a2', 'token-aaaa', 'red')).toMatchObject({ ok: true, seat: 0 });
    expect(svc.start('a2')).toEqual({ ok: false, code: 'notHost' });
  });

  it('keeps the host when a lower seat leaves the lobby', () => {
    const { svc } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.join(code, 'c', 'token-cccc', 'green');
    svc.leave('a');
    svc.join(code, 'd', 'token-dddd', 'red');
    svc.leave('c');
    expect(svc.find('b')!.player.seat).toBe(svc.store.get(code)!.hostSeat);
  });

  it('keeps seats compact and passes host on when the host leaves the lobby', () => {
    const { svc } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.join(code, 'c', 'token-cccc', 'green');
    svc.leave('a');
    const room = svc.store.get(code)!;
    expect(room.players.map((p) => [p.seat, p.color])).toEqual([
      [0, 'blue'],
      [1, 'green'],
    ]);
    expect(room.hostSeat).toBe(0);
  });

  it('holds a dropped seat for 30 s; the same token reclaims it mid-game', () => {
    const { svc, clock } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.setReady('b', true);
    svc.start('a');
    svc.disconnect('b');
    expect(svc.view(svc.store.get(code)!).players[1]!.connected).toBe(false);
    clock.t += RECONNECT_WINDOW_MS - 1;
    expect(svc.join(code, 'b2', 'token-bbbb', 'blue')).toMatchObject({ ok: true, seat: 1 });
    expect(svc.find('b2')?.player.seat).toBe(1);
  });

  it('frees expired lobby seats and deletes rooms nobody returns to', () => {
    const { svc, clock } = setup();
    const code = hosted(svc);
    svc.join(code, 'b', 'token-bbbb', 'blue');
    svc.disconnect('b');
    clock.t += RECONNECT_WINDOW_MS;
    expect(svc.sweep()).toEqual({ changed: [code], deleted: [] });
    expect(svc.store.get(code)!.players).toHaveLength(1);

    svc.disconnect('a');
    clock.t += RECONNECT_WINDOW_MS;
    expect(svc.sweep().deleted).toEqual([code]);
    expect(svc.store.size).toBe(0);
  });

  it('refuses new rooms past the cap without evicting the caller', () => {
    const svc = new RoomService({ now: () => 0, random: Math.random }, 1);
    const code = hosted(svc);
    expect(svc.create('a', 'token-aaaa', 'red')).toEqual({ ok: false, code: 'rateLimited' });
    expect(svc.find('a')?.room.code).toBe(code);
  });

  it('keeps the room when its only player joins it again', () => {
    const { svc } = setup();
    const code = hosted(svc);
    expect(svc.join(code, 'a', 'token-other', 'blue')).toMatchObject({ ok: true, seat: 0 });
    expect(svc.store.get(code)?.players).toHaveLength(1);
  });

  it('gives up the current seat when a socket reclaims one elsewhere', () => {
    const { svc } = setup([0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5]);
    const first = hosted(svc);
    svc.disconnect('a');
    const second = svc.create('b', 'token-bbbb', 'red');
    if (!second.ok) throw new Error(second.code);
    svc.join(first, 'b', 'token-aaaa', 'red');
    expect(svc.store.get(second.room.code)).toBeUndefined();
    expect(svc.find('b')?.room.code).toBe(first);
  });

  it('never exposes tokens or socket ids in the public view', () => {
    const { svc } = setup();
    const code = hosted(svc);
    expect(JSON.stringify(svc.view(svc.store.get(code)!))).not.toMatch(/token|socket/);
  });

  describe('map: truck and suggestions', () => {
    /** A room with host "a" and guests "b" (seat 1) and "c" (seat 2). */
    function trio() {
      const { svc, clock } = setup();
      const code = hosted(svc);
      svc.join(code, 'b', 'token-bbbb', 'blue');
      svc.join(code, 'c', 'token-cccc', 'green');
      return { svc, clock, room: svc.store.get(code)! };
    }

    it('only the host drives; the position is stored and published', () => {
      const { svc, room } = trio();
      expect(svc.drive('b', 1, '2')).toEqual({ ok: false, code: 'notHost' });
      expect(svc.drive('ghost', 1, null)).toEqual({ ok: false, code: 'notInRoom' });
      expect(svc.view(room).truck).toBeNull();
      expect(svc.drive('a', 1.456, null)).toMatchObject({ ok: true });
      expect(svc.view(room).truck).toEqual({ at: 1.46, levelId: null });
    });

    it('a pad takes its exact position from the level order, and unknown levels or spots are refused', () => {
      const { svc, room } = trio();
      expect(svc.drive('a', 0.3, '3')).toMatchObject({ ok: true });
      expect(svc.view(room).truck).toEqual({ at: 2, levelId: '3' });
      expect(svc.drive('a', 0, 'nope')).toEqual({ ok: false, code: 'unknownLevel' });
      expect(svc.drive('a', 99, null)).toEqual({ ok: false, code: 'unknownLevel' });
      expect(svc.view(room).truck?.levelId).toBe('3');
    });

    it('guests suggest one level each; the host cannot, and null withdraws', () => {
      const { svc, room } = trio();
      expect(svc.suggest('a', '2')).toEqual({ ok: false, code: 'notGuest' });
      expect(svc.suggest('b', 'nope')).toEqual({ ok: false, code: 'unknownLevel' });
      svc.suggest('b', '2');
      svc.suggest('c', '3');
      svc.suggest('b', '4');
      expect(svc.view(room).suggestions).toEqual([{ seat: 1, levelId: '4' }, { seat: 2, levelId: '3' }]);
      svc.suggest('c', null);
      expect(svc.view(room).suggestions).toEqual([{ seat: 1, levelId: '4' }]);
    });

    it('clears suggestions when a level starts or ends, and keeps the truck for late joiners', () => {
      const { svc, room } = trio();
      svc.drive('a', 1, '2');
      svc.suggest('b', '3');
      svc.start('a');
      expect(svc.view(room).suggestions).toEqual([]);
      expect(svc.suggest('b', '2')).toEqual({ ok: false, code: 'alreadyPlaying' });
      expect(svc.drive('a', 0, '1')).toEqual({ ok: false, code: 'alreadyPlaying' });
      svc.endGame(room.code);
      svc.suggest('c', '2');
      expect(svc.view(room).suggestions).toEqual([{ seat: 2, levelId: '2' }]);
      // The truck is still where the host left it, so someone reconnecting sees it at once.
      expect(svc.view(room).truck).toEqual({ at: 1, levelId: '2' });
    });

    it('suggestions follow the player when seats renumber, and a promoted guest is no longer a suggester', () => {
      const { svc, clock, room } = trio();
      svc.suggest('b', '2');
      svc.suggest('c', '3');
      // Guest b leaves the lobby: c moves to seat 1 and keeps its suggestion, b's is gone.
      svc.leave('b');
      expect(svc.view(room).suggestions).toEqual([{ seat: 1, levelId: '3' }]);
      // The host drops for longer than the grace period: c becomes host and its suggestion is hidden.
      svc.disconnect('a');
      clock.t += HOST_GRACE_MS + 1;
      svc.sweep();
      expect(svc.view(room).hostSeat).toBe(1);
      expect(svc.view(room).suggestions).toEqual([]);
      // The new host can drive.
      expect(svc.drive('c', 1, '2')).toMatchObject({ ok: true });
    });
  });
});
