

import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { randomInt } from 'crypto'

const CODE_TTL_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5
const MAX_CODES_PER_WINDOW = 5
const WINDOW_MS = 15 * 60 * 1000

export async function createLoginCode(userId: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const codeHash = await bcrypt.hash(code, 8)

  const recent = await db.loginCode.count({
    where: { userId, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
  })
  if (recent >= MAX_CODES_PER_WINDOW) {
    throw new Error('TOO_MANY_CODES')
  }

  await db.loginCode.create({
    data: { userId, codeHash, expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  })

  return code
}

export async function verifyLoginCode(userId: string, code: string): Promise<boolean> {
  const clean = String(code || '').replace(/\D/g, '')
  if (clean.length !== 6) return false

  const record = await db.loginCode.findFirst({
    where: { userId, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  })
  if (!record) return false
  if (record.attempts >= MAX_ATTEMPTS) return false

  const valid = await bcrypt.compare(clean, record.codeHash)
  if (!valid) {
    await db.loginCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    })
    return false
  }

  await db.loginCode.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  })
  db.loginCode.deleteMany({
    where: { userId, usedAt: { not: null } },
  }).catch(() => {})

  return true
}

export async function remainingAttempts(userId: string): Promise<number> {
  const record = await db.loginCode.findFirst({
    where: { userId, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  })
  if (!record) return 0
  return Math.max(0, MAX_ATTEMPTS - record.attempts)
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split('@')
  if (!domain) return email
  const visible = user.slice(0, Math.min(2, user.length))
  return `${visible}${'*'.repeat(Math.max(2, user.length - 2))}@${domain}`
}
