export class RateLimiter {
  constructor() {
    this.buckets = new Map();
  }

  check(key, limit, windowMs, now = Date.now()) {
    const entry = this.buckets.get(key) || [];
    const cutoff = now - windowMs;
    const recent = entry.filter((ts) => ts > cutoff);

    if (recent.length >= limit) {
      this.buckets.set(key, recent);
      const retryAfterMs = Math.max(0, windowMs - (now - recent[0]));
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return { allowed: true, remaining: limit - recent.length, retryAfterMs: 0 };
  }

  cleanup(maxAgeMs = 10 * 60 * 1000, now = Date.now()) {
    const cutoff = now - maxAgeMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, kept);
      }
    }
  }
}

export const rateLimiter = new RateLimiter();
