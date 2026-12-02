import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const items = await db.storeItem.findMany({
    orderBy: [{ category: 'asc' }, { price: 'asc' }],
  })

  const grouped: Record<string, typeof items> = {
    powerup: [],
    avatar: [],
    premium: [],
    bundle: [],
  }
  for (const it of items) {
    if (!grouped[it.category]) grouped[it.category] = []
    grouped[it.category].push(it)
  }

  return NextResponse.json({ items, grouped })
}
