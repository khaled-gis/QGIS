interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRate = globalThis as unknown as {
  __loginRateBuckets?: Map<string, Bucket>;
};

const buckets = (globalForRate.__loginRateBuckets ??= new Map<string, Bucket>());

const MAX_ATTEMPTS = 5;
const MAX_IP_ATTEMPTS = 15;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkLoginRateLimit(key: string, maxAttempts = MAX_ATTEMPTS): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAt) {
    return { allowed: true, remaining: maxAttempts, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - existing.count),
    retryAfterSeconds: 0,
  };
}

export { MAX_IP_ATTEMPTS };

export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
  }

  // Light cleanup so memory stays bounded
  if (buckets.size > 500) {
    for (const [k, v] of buckets.entries()) {
      if (now >= v.resetAt) buckets.delete(k);
    }
  }
}

export function clearLoginRateLimit(key: string): void {
  buckets.delete(key);
}
