import { after, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { normalizePhoneForDialing } from '@/lib/contact-links'
import { prisma } from '@/lib/prisma'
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
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    if (!viewer.canRegister) return NextResponse.json({ error: 'Registration is for Servants Prep students.' }, { status: 403 })
    if (viewer.readOnly) return NextResponse.json({ error: 'Registration is unavailable in View as mode.' }, { status: 403 })

    const form = await request.formData().catch(() => null)
    if (!form) return NextResponse.json({ error: 'Choose a permission slip and submit the form again.' }, { status: 400 })
    const retreatKey = form.get('retreatKey')
    if (typeof retreatKey !== 'string' || !retreatKey) {
      return NextResponse.json({ error: 'Choose a retreat.' }, { status: 400 })
    }
    const fullName = String(form.get('fullName') ?? '').trim()
    const phone = String(form.get('phone') ?? '').trim()
    const shirtSize = RETREAT_SIZES.find(size => size === form.get('shirtSize'))
    const crewneckSize = RETREAT_SIZES.find(size => size === form.get('crewneckSize'))
    const slip = form.get('permissionSlip')

    const uploadedSlip = slip instanceof File && (slip.name || slip.size) ? slip : null
    const slipType = uploadedSlip && RETREAT_SLIP_TYPES.find(type => type === uploadedSlip.type)
    if (uploadedSlip && (!slipType || !uploadedSlip.size || uploadedSlip.size > RETREAT_SLIP_MAX_BYTES)) {
      return NextResponse.json({ error: 'Upload a signed permission slip as a PDF, JPG, or PNG up to 4 MB.' }, { status: 400 })
    }

    const slipData = uploadedSlip && slipType ? {
      permissionSlip: new Uint8Array(await uploadedSlip.arrayBuffer()),
      permissionSlipContentType: slipType,
    } : null
    const validContact = fullName && fullName.length <= 160 && normalizePhoneForDialing(phone) && phone.length <= 40
    const userId = viewer.user.id
    const saved = await prisma.$transaction(async (tx) => {
      // Hold the schedule until the registration commits so a simultaneous
      // staff edit cannot close the window between its check and the write.
      await tx.$queryRaw`SELECT 1 FROM "Retreat" WHERE "id" = ${retreatKey} FOR SHARE`
      const retreat = await tx.retreat.findUnique({ where: { id: retreatKey } })
      if (!retreat) return 'missing'
      const today = retreatCalendarDay()
      const status = retreatRegistrationStatus(retreat, today)
      if (status !== 'open') {
        if (status !== 'closed' || !slipData || !canAddRetreatSlip(retreat, today)) return 'closed'
        const completed = await tx.retreatRegistration.updateMany({
          where: { retreatKey, userId, fullName: { not: null }, permissionSlipContentType: null },
          data: slipData,
        })
        return completed.count ? 'saved' : 'closed'
      }
      if (!slipData) return 'missing-slip'
      if (!validContact || !shirtSize || !crewneckSize) return 'invalid'
      const booking = { fullName, phone, shirtSize, crewneckSize, ...slipData }
      const created = await tx.retreatRegistration.createMany({
        data: { retreatKey, userId, ...booking }, skipDuplicates: true,
      })
      if (created.count) return 'saved'
      const completed = await tx.retreatRegistration.updateMany({
        where: { retreatKey, userId, permissionSlipContentType: null },
        data: booking,
      })
      return completed.count ? 'saved' : 'unchanged'
    })
    if (saved === 'missing') return NextResponse.json({ error: 'Retreat not found.' }, { status: 404 })
    if (saved === 'closed') return NextResponse.json({ error: 'Registration for this retreat is closed.' }, { status: 409 })
    if (saved === 'missing-slip') return NextResponse.json({ error: 'Upload your signed permission slip to register.' }, { status: 400 })
    if (saved === 'invalid') return NextResponse.json({ error: 'Enter a full name, phone number, and both clothing sizes.' }, { status: 400 })
    if (saved === 'saved') after(scheduleRetreatSheetSync)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(error)
  }
}
