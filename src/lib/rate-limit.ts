

type Bucket = { hits: number[] }

const buckets = new Map<string, Bucket>()

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000
let lastCleanup = Date.now()

function cleanup(now: number, windowMs: number) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return
  lastCleanup = now
  const cutoff = now - Math.max(windowMs, 15 * 60 * 1000)
  for (const [key, bucket] of buckets) {

    const last = bucket.hits[bucket.hits.length - 1]
    if (last === undefined || last < cutoff) buckets.delete(key)
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return req.headers.get('x-real-ip') || 'unknown'
}

export function rateLimitByKey(
  key: string,
  limit: number,
  windowMs: number
): { ok: boolean; remaining: number; retryAfter: number } {
  const now = Date.now()
  cleanup(now, windowMs)

  const bucket = buckets.get(key) ?? { hits: [] }
  bucket.hits = bucket.hits.filter((t) => t > now - windowMs)

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0]
    buckets.set(key, bucket)
    return {
      ok: false,
      remaining: 0,
      retryAfter: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    }
  }

  bucket.hits.push(now)
  buckets.set(key, bucket)
  return { ok: true, remaining: limit - bucket.hits.length, retryAfter: 0 }
}

export function rateLimit(
  req: Request,
  route: string,
  limit: number,
  windowMs: number = 60_000
) {
  return rateLimitByKey(`${route}:${getClientIp(req)}`, limit, windowMs)
}

export function peekRateLimitByKey(
  key: string,
  limit: number,
  windowMs: number
): { ok: boolean; retryAfter: number } {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket) return { ok: true, retryAfter: 0 }
  const hits = bucket.hits.filter((t) => t > now - windowMs)
  if (hits.length >= limit) {
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000)),
    }
  }
  return { ok: true, retryAfter: 0 }
}

export function tooMany(retryAfter: number, msg = 'Demasiadas peticiones. Espera un momentico e inténtalo de nuevo plis 🙏') {
  return Response.json(
    { error: msg },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  )
}
