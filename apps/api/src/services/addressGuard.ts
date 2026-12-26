import { RateLimiter } from './rateLimit.js';

/** Open sockets allowed from one address; a whole household or cafe can share one. */
export const MAX_CONNECTIONS_PER_ADDRESS = 32;
/** Create and join attempts: a burst for a group arriving together, then one every 2 s. */
export const ENTRY_BURST = 20;
export const ENTRY_PER_SECOND = 0.5;
/** An address with no sockets is forgotten after this long, once its budget has refilled. */
const FORGET_AFTER_MS = (ENTRY_BURST / ENTRY_PER_SECOND) * 1000;

interface Entry {
  sockets: number;
  limiter: RateLimiter;
  lastSeen: number;
}

/**
 * Limits that survive reconnects. The per-socket limiter resets with every new connection, so
 * room spam and room-code guessing are bounded per client address here.
 */
export class AddressGuard {
  private readonly entries = new Map<string, Entry>();

  /**
   * @param now - clock in ms
   */
  constructor(private readonly now: () => number) {}

  /**
   * Count a new socket.
   * @param address - client address
   * @returns false if the address already has too many
   */
  connect(address: string): boolean {
    const e = this.entry(address);
    if (e.sockets >= MAX_CONNECTIONS_PER_ADDRESS) return false;
    e.sockets += 1;
    return true;
  }

  /** @param address - client address of a socket that closed */
  disconnect(address: string): void {
    const e = this.entries.get(address);
    if (!e) return;
    e.sockets -= 1;
    e.lastSeen = this.now();
  }

  /**
   * Spend one create/join attempt.
   * @param address - client address
   * @returns true if it may go through
   */
  allowEntry(address: string): boolean {
    return this.entry(address).limiter.take();
  }

  /** Drop idle addresses so the map cannot grow for ever. */
  sweep(): void {
    for (const [address, e] of this.entries) {
      if (e.sockets <= 0 && this.now() - e.lastSeen >= FORGET_AFTER_MS) this.entries.delete(address);
    }
  }

  /**
   * @param address - client address
   * @returns its record, created on first sight
   */
  private entry(address: string): Entry {
    let e = this.entries.get(address);
    if (!e) {
      e = { sockets: 0, limiter: new RateLimiter(this.now, ENTRY_BURST, ENTRY_PER_SECOND), lastSeen: this.now() };
      this.entries.set(address, e);
    }
    e.lastSeen = this.now();
    return e;
  }
}

/**
 * The address limits are keyed on. Behind a proxy every socket has the proxy's address, so the
 * last X-Forwarded-For entry (the one the proxy appended; earlier ones are client-supplied) is
 * used instead.
 * @param handshake - socket handshake
 * @param trustProxy - whether a proxy is known to set the header
 * @returns the client address
 */
export function clientAddress(
  handshake: { address: string; headers: Record<string, string | string[] | undefined> },
  trustProxy: boolean,
): string {
  if (trustProxy) {
    const forwarded = String(handshake.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim();
    if (forwarded) return forwarded;
  }
  return handshake.address;
}
