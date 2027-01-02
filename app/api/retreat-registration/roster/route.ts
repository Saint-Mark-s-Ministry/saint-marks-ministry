import { after, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'
import { RETREAT_ATTENDEE_ROLES } from '@/lib/retreat-registration'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { scheduleRetreatSheetSync } from '@/lib/retreat-registration-sheets'

export async function POST(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    if (!viewer.canManageRoster || viewer.readOnly) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const form = await request.formData().catch(() => null)
    if (!form) return NextResponse.json({ error: 'Invalid roster update.' }, { status: 400 })
    const registrationId = form.get('registrationId')
    const userId = form.get('userId')
    // An editor opened before deployment still submits the original account key.
    const identity = typeof registrationId === 'string' && registrationId
      ? { id: registrationId }
      : registrationId === null && typeof userId === 'string' && userId ? { userId } : null
    const retreatKey = form.get('retreatKey')
    const amount = String(form.get('paymentAmount') ?? '').trim()
    const attendeeRole = RETREAT_ATTENDEE_ROLES.find(role => role === form.get('attendeeRole'))
    const paid = String(form.get('paid') ?? '').trim()
    const paymentReceivedBy = String(form.get('paymentReceivedBy') ?? '').trim()
    const paymentMethod = String(form.get('paymentMethod') ?? '').trim()
    const cabinAssignment = String(form.get('cabinAssignment') ?? '').trim()
    if (!identity || typeof retreatKey !== 'string' || !retreatKey || !attendeeRole ||
        (amount && !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount)) ||
        [paid, paymentReceivedBy, paymentMethod, cabinAssignment].some(value => value.length > 120)) {
      return NextResponse.json({ error: 'Check the role, amount, and text fields.' }, { status: 400 })
    }
    const result = await prisma.retreatRegistration.updateMany({
      where: { retreatKey, ...identity },
      data: {
        trackingCheckbox: form.get('trackingCheckbox') === 'on',
        attended: form.get('attended') === 'on',
        paid: paid || null,
        paymentAmount: amount || null,
        paymentReceivedBy: paymentReceivedBy || null,
        paymentMethod: paymentMethod || null,
        cabinAssignment: cabinAssignment || null,
        attendeeRole,
      },
    })
    if (!result.count) return NextResponse.json({ error: 'Registration not found.' }, { status: 404 })
    after(scheduleRetreatSheetSync)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(error)
  }
}
