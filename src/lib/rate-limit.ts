/**
 * Small in-memory sliding-window rate limiter keyed by client IP.
 * NOTE: on serverless each instance has its own memory, so this only slows down abuse; for hard limits
 * add Vercel's WAF/Firewall rate limiting or a shared store (e.g. Upstash Redis).
 */
const hits = new Map<string, number[]>();

export function clientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0].trim() : request.headers.get('x-real-ip')) || 'unknown';
}

/** Returns true if the request is allowed, false if the caller exceeded `limit` hits per `windowMs`. */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return true;
}
