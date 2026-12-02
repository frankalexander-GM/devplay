

import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { createHmac } from 'crypto'

const TOKEN_TTL_MS = 30 * 60 * 1000

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url')
}

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, username: true, isGuest: true },
  })
  if (!user || user.isGuest) {
    return NextResponse.json({ error: 'No disponible para invitados' }, { status: 403 })
  }

  const secret = process.env.REALTIME_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret) {
    console.error('[realtime-token] FALTA REALTIME_SECRET/NEXTAUTH_SECRET')
    return NextResponse.json({ error: 'Error del servidor' }, { status: 500 })
  }

  const exp = Date.now() + TOKEN_TTL_MS
  const payload = b64url(JSON.stringify({ uid: user.id, un: user.username, exp }))
  const sig = createHmac('sha256', secret).update(`${exp}.${payload}`).digest('base64url')

  return NextResponse.json(
    { token: `${exp}.${payload}.${sig}`, expiresIn: TOKEN_TTL_MS },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
