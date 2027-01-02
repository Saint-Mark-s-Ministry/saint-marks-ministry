import { after, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { normalizePhoneForDialing } from '@/lib/contact-links'
import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rate-limit'
import { getRegistrationName } from '@/lib/registration-name'
import { guestEmail, registerGuest } from '@/lib/retreat-guest'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { scheduleRetreatSheetSync } from '@/lib/retreat-registration-sheets'
import {
  RETREAT_SIZES, RETREAT_SLIP_MAX_BYTES, RETREAT_SLIP_TYPES,
} from '@/lib/retreat-registration'
import { canAddRetreatSlip, retreatCalendarDay, retreatRegistrationStatus, retreatVisibility } from '@/lib/retreat-schedule'

export async function GET() {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })

    const retreat = await prisma.retreat.findFirst({
      where: retreatVisibility(viewer, retreatCalendarDay()),
      select: { id: true },
    })
    return NextResponse.json({ available: !!retreat }, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer && viewer.status !== 401) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    const account = 'error' in viewer ? null : viewer
    if (account?.readOnly) return NextResponse.json({ error: 'Registration is unavailable in read-only mode.' }, { status: 403 })

    const form = await request.formData().catch(() => null)
    if (!form) return NextResponse.json({ error: 'Choose a permission slip and submit the form again.' }, { status: 400 })
    const retreatKey = form.get('retreatKey')
    if (typeof retreatKey !== 'string' || !retreatKey) {
      return NextResponse.json({ error: 'Choose a retreat.' }, { status: 400 })
    }
    const fullName = getRegistrationName({ firstName: form.get('firstName'), lastName: form.get('lastName') })
    const phone = String(form.get('phone') ?? '').trim()
    const shirtSize = RETREAT_SIZES.find(size => size === form.get('shirtSize'))
    const crewneckSize = RETREAT_SIZES.find(size => size === form.get('crewneckSize'))
    const email = account ? null : guestEmail(form.get('email'))
    const code = String(form.get('code') ?? '').trim()
    if (!account) {
      if (!email || !/^\d{6}$/.test(code)) {
        return NextResponse.json({ error: 'Enter your email and the six-digit code we sent you.' }, { status: 400 })
      }
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
      const limits = await Promise.all([
        checkRateLimit(`retreat-verify:${email}`, 5, 10 * 60_000),
        checkRateLimit(`retreat-verify-ip:${ip}`, 40, 10 * 60_000),
      ])
      if (limits.some(limit => !limit.allowed)) return NextResponse.json({ error: 'Too many attempts. Try again in 10 minutes.' }, { status: 429 })
    }
    const slip = account?.isStudent ? form.get('permissionSlip') : null

    const uploadedSlip = slip instanceof File && (slip.name || slip.size) ? slip : null
    const slipType = uploadedSlip && RETREAT_SLIP_TYPES.find(type => type === uploadedSlip.type)
    if (uploadedSlip && (!slipType || !uploadedSlip.size || uploadedSlip.size > RETREAT_SLIP_MAX_BYTES)) {
      return NextResponse.json({ error: 'Upload a signed permission slip as a PDF, JPG, or PNG up to 4 MB.' }, { status: 400 })
    }

    const slipData = uploadedSlip && slipType ? {
      permissionSlip: new Uint8Array(await uploadedSlip.arrayBuffer()),
      permissionSlipContentType: slipType,
    } : null
    const validContact = normalizePhoneForDialing(phone) && phone.length <= 40
    const saved = await prisma.$transaction(async (tx) => {
      // Hold the schedule until the registration commits so a simultaneous
      // staff edit cannot close the window between its check and the write.
      await tx.$queryRaw`SELECT 1 FROM "Retreat" WHERE "id" = ${retreatKey} FOR SHARE`
      const retreat = await tx.retreat.findUnique({ where: { id: retreatKey } })
      if (!retreat) return 'missing'
      const today = retreatCalendarDay()
      const status = retreatRegistrationStatus(retreat, today)
      if (status !== 'open') {
        if (status !== 'closed' || !account?.isStudent || !slipData || !canAddRetreatSlip(retreat, today)) return 'closed'
        const completed = await tx.retreatRegistration.updateMany({
          where: { retreatKey, userId: account.user.id, fullName: { not: null }, permissionSlipContentType: null },
          data: slipData,
        })
        return completed.count ? 'saved' : 'closed'
      }
      if (account?.isStudent && !slipData) return 'missing-slip'
      if (!fullName || fullName.length > 160) return 'invalid-name'
      if (!validContact || !shirtSize || !crewneckSize) return 'invalid'
      const details = { fullName, phone, shirtSize, crewneckSize }
      if (email) return registerGuest(tx, retreatKey, email, code, details)
      if (!account) return 'invalid'
      const userId = account.user.id
      const booking = { ...details, ...slipData, attendeeRole: account.isStudent ? 'Student' : 'Servant' }
      const created = await tx.retreatRegistration.createMany({
        data: { retreatKey, userId, ...booking }, skipDuplicates: true,
      })
      if (created.count) return 'saved'
      if (!account.isStudent) return 'unchanged'
      const completed = await tx.retreatRegistration.updateMany({
        where: { retreatKey, userId, permissionSlipContentType: null },
        data: booking,
      })
      return completed.count ? 'saved' : 'unchanged'
    })
    if (saved === 'missing') return NextResponse.json({ error: 'Retreat not found.' }, { status: 404 })
    if (saved === 'closed') return NextResponse.json({ error: 'Registration for this retreat is closed.' }, { status: 409 })
    if (saved === 'invalid-code') return NextResponse.json({ error: 'That code is incorrect or expired. Try again or request a new code.' }, { status: 400 })
    if (saved === 'sign-in') return NextResponse.json({ error: 'Please sign in with this email to register.' }, { status: 409 })
    if (saved === 'missing-slip') return NextResponse.json({ error: 'Upload your signed permission slip to register.' }, { status: 400 })
    if (saved === 'invalid-name') return NextResponse.json({ error: 'Enter your first and last name, up to 160 characters combined.' }, { status: 400 })
    if (saved === 'invalid') return NextResponse.json({ error: 'Enter your phone number and both clothing sizes.' }, { status: 400 })
    if (saved === 'saved') after(scheduleRetreatSheetSync)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(error)
  }
}
