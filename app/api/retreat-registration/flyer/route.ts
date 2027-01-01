import { NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'
import { RETREAT_FLYER_TYPES } from '@/lib/retreat-registration'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { retreatCalendarDay, retreatVisibility } from '@/lib/retreat-schedule'

export async function GET(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })

    const retreatKey = new URL(request.url).searchParams.get('retreatKey')
    if (!retreatKey) return NextResponse.json({ error: 'Choose a retreat.' }, { status: 400 })

    const retreat = await prisma.retreat.findFirst({
      where: { id: retreatKey, ...retreatVisibility(viewer, retreatCalendarDay()) },
      select: { flyerPhoto: true, flyerContentType: true },
    })
    const type = RETREAT_FLYER_TYPES.find(type => type === retreat?.flyerContentType)
    if (!retreat?.flyerPhoto || !type) {
      return NextResponse.json({ error: 'Flyer photo not found.' }, { status: 404 })
    }

    return new Response(new Uint8Array(retreat.flyerPhoto), {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return handleApiError(error)
  }
}
