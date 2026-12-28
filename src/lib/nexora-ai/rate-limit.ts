type Bucket = { hits: number[] };

export function createRateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();

  return (key: string, now = Date.now()) => {
    const recent = (buckets.get(key)?.hits ?? []).filter((hit) => now - hit < windowMs);
    if (recent.length >= limit) {
      buckets.set(key, { hits: recent });
      return false;
    }
    recent.push(now);
    buckets.set(key, { hits: recent });
    if (buckets.size > 2000) {
      const oldest = buckets.keys().next().value;
      if (oldest) buckets.delete(oldest);
    }
    return true;
  };
}
