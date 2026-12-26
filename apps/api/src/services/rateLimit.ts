/**
 * Token bucket per socket. Taps are bursty (a quick triple-tap queue), so allow a small burst
 * but cap the sustained rate well above what a human can tap.
 */
export class RateLimiter {
  private tokens: number;
  private last: number;

  /**
   * @param now - clock in ms (injected for tests)
   * @param capacity - largest burst
   * @param perSecond - sustained refill rate
   */
  constructor(
    private readonly now: () => number,
    private readonly capacity = 20,
    private readonly perSecond = 12,
  ) {
    this.tokens = capacity;
    this.last = now();
  }

  /**
   * Spend one token if there is one.
   * @returns true if the message may go through
   */
  take(): boolean {
    const t = this.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((t - this.last) / 1000) * this.perSecond);
    this.last = t;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
