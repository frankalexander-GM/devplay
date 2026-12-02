

import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimitByKey } from '@/lib/rate-limit'

const MAX_API_RPM = 300
const MAX_BODY_BYTES = 1 * 1024 * 1024

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  const contentLength = Number(req.headers.get('content-length') || 0)
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Cuerpo demasiado grande' },
      { status: 413 }
    )
  }

  const ip = getClientIp(req)
  const rl = rateLimitByKey(`global:${ip}`, MAX_API_RPM, 60_000)
  if (!rl.ok) {
    console.warn(`[middleware] rate limit global alcanzado por ${ip} en ${pathname}`)
    return NextResponse.json(
      { error: 'Demasiadas peticiones. Respira un segundo y prueba otra vez plis 🙏' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } }
    )
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/api/:path*'],
}
