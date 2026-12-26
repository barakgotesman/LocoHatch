import { describe, expect, it } from 'vitest';
import { AddressGuard, ENTRY_BURST, MAX_CONNECTIONS_PER_ADDRESS, clientAddress } from './addressGuard.js';

describe('address limits', () => {
  it('caps sockets per address and frees the slot on disconnect', () => {
    const guard = new AddressGuard(() => 0);
    for (let i = 0; i < MAX_CONNECTIONS_PER_ADDRESS; i++) expect(guard.connect('a')).toBe(true);
    expect(guard.connect('a')).toBe(false);
    expect(guard.connect('b')).toBe(true);
    guard.disconnect('a');
    expect(guard.connect('a')).toBe(true);
  });

  it('keeps the entry budget across reconnects, and refills it over time', () => {
    let t = 0;
    const guard = new AddressGuard(() => t);
    guard.connect('a');
    for (let i = 0; i < ENTRY_BURST; i++) expect(guard.allowEntry('a')).toBe(true);
    guard.disconnect('a');
    guard.sweep();
    guard.connect('a');
    expect(guard.allowEntry('a')).toBe(false);
    t += 2_000;
    expect(guard.allowEntry('a')).toBe(true);
  });

  it('reads the proxy-appended address only when the proxy is trusted', () => {
    const handshake = { address: '10.0.0.1', headers: { 'x-forwarded-for': '6.6.6.6, 1.2.3.4' } };
    expect(clientAddress(handshake, true)).toBe('1.2.3.4');
    expect(clientAddress(handshake, false)).toBe('10.0.0.1');
    expect(clientAddress({ address: '10.0.0.1', headers: {} }, true)).toBe('10.0.0.1');
  });
});
