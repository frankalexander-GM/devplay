import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { z } from 'zod'
import { createLoginCode, maskEmail } from '@/lib/login-code'
import { mailEnabled, sendMail, verificationCodeEmail } from '@/lib/mailer'
import { rateLimit, tooMany } from '@/lib/rate-limit'

const schema = z.object({
  email: z.string().email(),
})

export async function POST(req: NextRequest) {

  const rl = rateLimit(req, 'forgot-password', 5, 60_000)
  if (!rl.ok) return tooMany(rl.retryAfter)

  const body = await req.json()
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Email inválido' }, { status: 400 })
  }

  const email = parsed.data.email.toLowerCase()

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, username: true, isGuest: true, passwordHash: true },
  })

  if (!user || user.isGuest || !user.passwordHash) {
    return NextResponse.json({
      ok: true,
      message: 'Si el email existe, recibirás un código de recuperación',
    })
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

  const tpl = verificationCodeEmail(user.username, code, 'restablecer tu contraseña de DevPlay')
  const sent = mailEnabled()
    ? await sendMail({ to: email, subject: tpl.subject, html: tpl.html })
    : false

  if (!sent) {
    console.log(`[forgot-password] Código para ${email}: ${code}`)
  }

  return NextResponse.json({
    ok: true,
    message: 'Si el email existe, recibirás un código de recuperación',
    sentTo: maskEmail(email),

    demoCode: !sent && process.env.NODE_ENV === 'development' ? code : undefined,
  })
}
