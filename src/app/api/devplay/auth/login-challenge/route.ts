

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { createLoginCode, maskEmail } from '@/lib/login-code'
import { sendMail, verificationCodeEmail } from '@/lib/mailer'
import { rateLimit, rateLimitByKey, peekRateLimitByKey, tooMany } from '@/lib/rate-limit'

const FAIL_LIMIT = 15
const FAIL_WINDOW_MS = 15 * 60_000

export async function POST(req: NextRequest) {
  try {

    const rl = rateLimit(req, 'login-challenge', 10, 60_000)
    if (!rl.ok) return tooMany(rl.retryAfter)

    const body = await req.json().catch(() => null)
    const email = String(body?.email || '').trim().toLowerCase()
    const password = String(body?.password || '')
    if (!email || !password) {
      return NextResponse.json({ error: 'Faltan datos' }, { status: 400 })
    }

    const acctRl = rateLimitByKey(`login-acct:${email}`, 15, 15 * 60_000)
    if (!acctRl.ok) return tooMany(acctRl.retryAfter, 'Demasiados intentos para esta cuenta. Espera 15 minutos plis 🙏')

    const peek = peekRateLimitByKey(`login-fail:${email}`, FAIL_LIMIT, FAIL_WINDOW_MS)
    if (!peek.ok) {
      return tooMany(peek.retryAfter, 'Cuenta bloqueada temporalmente por intentos fallidos. Espera 15 minutos plis 🙏')
    }

    const user = await db.user.findUnique({ where: { email } })

    if (!user || user.isGuest || !user.passwordHash) {
      return NextResponse.json({ error: 'Email o contraseña incorrectos' }, { status: 401 })
    }

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {

      rateLimitByKey(`login-fail:${email}`, FAIL_LIMIT, FAIL_WINDOW_MS)
      return NextResponse.json({ error: 'Email o contraseña incorrectos' }, { status: 401 })
    }

    let code: string
    try {
      code = await createLoginCode(user.id)
    } catch (e: any) {
      if (e?.message === 'TOO_MANY_CODES') {
        return NextResponse.json(
          { error: 'Demasiados códigos enviados seguidos. Espera unos 15 minutos plis 🙏' },
          { status: 429 }
        )
      }
      throw e
    }

    const tpl = verificationCodeEmail(user.username, code, 'iniciar sesión en DevPlay')
    const sent = await sendMail({ to: user.email, subject: tpl.subject, html: tpl.html })

    return NextResponse.json({
      ok: true,
      sentTo: maskEmail(user.email),

      demoCode: sent ? undefined : code,
    })
  } catch (e) {
    console.error('login-challenge error', e)
    return NextResponse.json({ error: 'Error del servidor' }, { status: 500 })
  }
}
