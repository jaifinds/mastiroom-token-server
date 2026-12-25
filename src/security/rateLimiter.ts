/**
 * Sliding-window rate limiter for SpyVoice actions.
 * Prevents chat spam, rapid word-submission flooding, room-creation DoS,
 * and rewarded-ad claim spam.
 */

export interface RateLimitPolicy {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
}

export const RATE_LIMIT_POLICIES = {
  chat: { maxRequests: 1, windowMs: 1500 }, // max 1 message per 1.5s per player
  wordSubmission: { maxRequests: 5, windowMs: 60_000 }, // max 5 per minute
  roomCreate: { maxRequests: 3, windowMs: 30_000 }, // max 3 per 30s
  rewardedAdClaim: { maxRequests: 3, windowMs: 60_000 }, // max 3-ad streak per 60s policy window
} as const satisfies Record<string, RateLimitPolicy>;

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  check(
    bucketKey: string,
    policy: RateLimitPolicy,
    nowMs: number = Date.now(),
  ): RateLimitDecision {
    const cutoff = nowMs - policy.windowMs;
    const prev = this.buckets.get(bucketKey) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= policy.maxRequests) {
      const oldest = active[0];
      const retryAfterMs = Math.max(1, oldest + policy.windowMs - nowMs);
      this.buckets.set(bucketKey, active);
      return {
        allowed: false,
        retryAfterMs,
        remaining: 0,
      };
    }

    active.push(nowMs);
    this.buckets.set(bucketKey, active);
    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(0, policy.maxRequests - active.length),
    };
  }

  reset(bucketKey?: string): void {
    if (bucketKey) {
      this.buckets.delete(bucketKey);
    } else {
      this.buckets.clear();
    }
  }
}

export const rateLimiter = new SlidingWindowRateLimiter();
