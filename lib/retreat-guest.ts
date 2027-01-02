import { createHmac, randomInt } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { normalizeEmail } from '@/lib/email'
import { sendEmail } from '@/lib/mail/send'
import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rate-limit'

const lifetime = 10 * 60 * 1000

export function guestEmail(value: unknown) {
  const email = normalizeEmail(value)
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

function hashCode(retreatKey: string, email: string, code: string) {
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret) throw new Error('Missing sign-in secret')
  return createHmac('sha256', secret).update(JSON.stringify(['retreat', retreatKey, email, code])).digest('hex')
}

export async function sendGuestCode(retreatKey: string, email: string, ip: string) {
  const limits = await Promise.all([
    checkRateLimit(`retreat-send:${email}`, 3, lifetime),
    checkRateLimit(`retreat-send-ip:${ip}`, 20, lifetime),
  ])
  if (limits.some(limit => !limit.allowed)) return 'limited'

  const code = String(randomInt(1_000_000)).padStart(6, '0')
  const codeHash = hashCode(retreatKey, email, code)
  const expiresAt = new Date(Date.now() + lifetime)
  await prisma.retreatGuestCode.deleteMany({ where: { expiresAt: { lt: new Date() } } })
  await prisma.retreatGuestCode.upsert({
    where: { retreatKey_email: { retreatKey, email } },
    create: { retreatKey, email, codeHash, expiresAt },
    update: { codeHash, expiresAt },
  })
  const result = await sendEmail({
    tag: 'retreat-registration',
    to: email,
    subject: 'Your Servants Prep retreat registration code',
    text: `Your retreat registration code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
    html: `<p>Your retreat registration code is <strong>${code}</strong>.</p><p>It expires in 10 minutes. If you did not request it, ignore this email.</p>`,
  })
  if (result.status === 'sent') return 'sent'
  await prisma.retreatGuestCode.deleteMany({ where: { retreatKey, email, codeHash } })
  return 'failed'
}

export async function registerGuest(
  tx: Prisma.TransactionClient,
  retreatKey: string,
  email: string,
  code: string,
  details: { fullName: string; phone: string; shirtSize: string; crewneckSize: string },
) {
  const used = await tx.retreatGuestCode.deleteMany({
    where: { retreatKey, email, codeHash: hashCode(retreatKey, email, code), expiresAt: { gt: new Date() } },
  })
  if (!used.count) return 'invalid-code'
  // Only disclose an existing account after the guest proves ownership of the address.
  const account = await tx.user.findUnique({ where: { email }, select: { id: true } })
  if (account) return 'sign-in'
  const created = await tx.retreatRegistration.createMany({
    data: { retreatKey, guestEmail: email, attendeeRole: 'Servant', ...details },
    skipDuplicates: true,
  })
  return created.count ? 'saved' : 'unchanged'
}

export async function linkGuestRegistrations(userId: string, email: string) {
  // Called only on a real sign-in. A guest address is stored only after code verification.
  const guestEmail = normalizeEmail(email)
  const guest = await prisma.retreatRegistration.findFirst({ where: { guestEmail }, select: { id: true } })
  if (!guest) return
  await prisma.$transaction(async tx => {
    const account = await tx.user.findUnique({
      where: { id: userId, email: guestEmail, isDisabled: false, mustChangePassword: false },
      select: { email: true, role: true, roleAssignments: { where: { revokedAt: null }, select: { tag: true } } },
    })
    if (!account) return
    const isStudent = account.role === 'STUDENT' || account.roleAssignments.some(role => role.tag === 'SERVANTS_PREP_STUDENT')
    await tx.retreatRegistration.updateMany({
      where: { guestEmail: account.email, userId: null, retreat: { registrations: { none: { userId } } } },
      data: { userId, guestEmail: null, attendeeRole: isStudent ? 'Student' : 'Servant' },
    })
  })
}
