import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  const { username } = await params
  const user = await db.user.findUnique({
    where: { username },
    select: { id: true, username: true },
  })
  if (!user) return NextResponse.json({ user: null }, { status: 404 })
  return NextResponse.json({ user })
}
