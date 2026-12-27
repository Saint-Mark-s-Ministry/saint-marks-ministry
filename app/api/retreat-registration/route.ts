import { after, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { normalizePhoneForDialing } from '@/lib/contact-links'
import { prisma } from '@/lib/prisma'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { scheduleRetreatSheetSync } from '@/lib/retreat-registration-sheets'
import {
  RETREAT_SIZES, RETREAT_SLIP_MAX_BYTES, RETREAT_SLIP_TYPES, SERVANTS_PREP_RETREAT_KEY as retreatKey,
} from '@/lib/retreat-registration'

export async function POST(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    if (!viewer.canRegister) return NextResponse.json({ error: 'Registration is for Servants Prep students.' }, { status: 403 })
    if (viewer.readOnly) return NextResponse.json({ error: 'Registration is unavailable in View as mode.' }, { status: 403 })

    const form = await request.formData().catch(() => null)
    if (!form) return NextResponse.json({ error: 'Choose a permission slip and submit the form again.' }, { status: 400 })
    const fullName = String(form.get('fullName') ?? '').trim()
    const phone = String(form.get('phone') ?? '').trim()
    const shirtSize = RETREAT_SIZES.find(size => size === form.get('shirtSize'))
    const crewneckSize = RETREAT_SIZES.find(size => size === form.get('crewneckSize'))
    const slip = form.get('permissionSlip')

    if (!fullName || fullName.length > 160 || !normalizePhoneForDialing(phone) || phone.length > 40) {
      return NextResponse.json({ error: 'Enter a full name and valid phone number.' }, { status: 400 })
    }
    if (!shirtSize || !crewneckSize) {
      return NextResponse.json({ error: 'Choose both clothing sizes.' }, { status: 400 })
    }
    const uploadedSlip = slip instanceof File && (slip.name || slip.size) ? slip : null
    const slipType = uploadedSlip && RETREAT_SLIP_TYPES.find(type => type === uploadedSlip.type)
    if (uploadedSlip && (!slipType || !uploadedSlip.size || uploadedSlip.size > RETREAT_SLIP_MAX_BYTES)) {
      return NextResponse.json({ error: 'Upload a signed permission slip as a PDF, JPG, or PNG up to 4 MB.' }, { status: 400 })
    }

    const booking = {
      fullName, phone, shirtSize, crewneckSize,
      ...(uploadedSlip && slipType ? {
        permissionSlip: new Uint8Array(await uploadedSlip.arrayBuffer()),
        permissionSlipContentType: slipType,
      } : {}),
    }
    const userId = viewer.user.id
    const saved = await prisma.$transaction(async (tx) => {
      const created = await tx.retreatRegistration.createMany({
        data: { retreatKey, userId, ...booking }, skipDuplicates: true,
      })
      if (created.count) return true
      const completed = await tx.retreatRegistration.updateMany({
        where: { retreatKey, userId, permissionSlipContentType: null },
        data: booking,
      })
      return completed.count > 0
    })
    if (saved) after(scheduleRetreatSheetSync)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(error)
  }
}
