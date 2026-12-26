/**
 * Simple in-memory sliding-window rate limiter for login brute-force protection.
 * Works per warm serverless instance (defense in depth alongside bcrypt cost).
 */
interface Bucket {
  timestamps: number[];
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_KEY = 8;
const MAX_BUCKETS = 500;

const buckets = new Map<string, Bucket>();

function pruneStale(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [k, b] of buckets.entries()) {
    const active = b.timestamps.filter((ts) => now - ts < WINDOW_MS);
    if (active.length === 0) buckets.delete(k);
    else b.timestamps = active;
  }
}

export function checkLoginRateLimit(
  key: string,
  now: number = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  const bucket = buckets.get(key);
  if (!bucket) return { allowed: true, retryAfterSeconds: 0 };

  const active = bucket.timestamps.filter((ts) => now - ts < WINDOW_MS);
  if (active.length === 0) {
    buckets.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  bucket.timestamps = active;

  if (active.length >= MAX_ATTEMPTS_PER_KEY) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordLoginFailure(key: string, now: number = Date.now()): void {
  pruneStale(now);
  const bucket = buckets.get(key);
  if (!bucket) {
    buckets.set(key, { timestamps: [now] });
    return;
  }
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < WINDOW_MS);
  bucket.timestamps.push(now);
}

export function clearLoginFailures(key: string): void {
  buckets.delete(key);
}

export function resetAllLoginRateLimits(): void {
  buckets.clear();
}
