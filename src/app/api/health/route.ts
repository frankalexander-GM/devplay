import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest) {
  const startedAt = Date.now()
  try {
    const users = await db.user.count()
    return NextResponse.json({
      ok: true,
      db: 'up',
      users,
      ms: Date.now() - startedAt,
      time: new Date().toISOString(),
    })
  } catch (err) {
    console.error('[health] db no responde:', err instanceof Error ? err.message.slice(0, 150) : err)
    return NextResponse.json(
      { ok: false, db: 'down', ms: Date.now() - startedAt, time: new Date().toISOString() },
      { status: 503 }
    )
  }
}
