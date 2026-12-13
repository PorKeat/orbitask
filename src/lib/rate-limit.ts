type Bucket = { count: number; resetAt: number };

const globalForRateLimit = globalThis as unknown as {
  orbitaskRateLimits?: Map<string, Bucket>;
};

const buckets =
  globalForRateLimit.orbitaskRateLimits ??
  (globalForRateLimit.orbitaskRateLimits = new Map());

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}
