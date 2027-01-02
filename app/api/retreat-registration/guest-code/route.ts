import { NextResponse } from 'next/server'
import { clientIp } from '@/lib/client-ip'
import { handleApiError } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'
import { guestEmail, sendGuestCode } from '@/lib/retreat-guest'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { retreatCalendarDay, retreatRegistrationStatus } from '@/lib/retreat-schedule'

export async function POST(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if (!('error' in viewer) || viewer.status !== 401) {
      return NextResponse.json({ error: 'Use your signed-in account to register.' }, { status: 403 })
    }
    const body = await request.json().catch(() => null)
    const email = guestEmail(body?.email)
    const retreatKey = body?.retreatKey
    if (!email || typeof retreatKey !== 'string' || !retreatKey) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
    }
    const retreat = await prisma.retreat.findUnique({
      where: { id: retreatKey },
      select: { startsOn: true, opensOn: true, closesOn: true },
    })
    if (!retreat || retreatRegistrationStatus(retreat, retreatCalendarDay()) !== 'open') {
      return NextResponse.json({ error: 'Registration for this retreat is closed.' }, { status: 409 })
    }
    const ip = clientIp(request.headers)
    const result = await sendGuestCode(retreatKey, email, ip)
    if (result === 'limited') return NextResponse.json({ error: 'Too many requests. Try again in 10 minutes.' }, { status: 429 })
    if (result === 'failed') return NextResponse.json({ error: 'We couldn’t send the code. Try again or sign in.' }, { status: 503 })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
