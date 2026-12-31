import { after, NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'
import { retreatFlyerContentType } from '@/lib/retreat-flyer'
import { blankSlipDownloadUrl, RETREAT_FLYER_MAX_BYTES } from '@/lib/retreat-registration'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { scheduleRetreatSheetSync } from '@/lib/retreat-registration-sheets'
import { parseRetreatDate } from '@/lib/retreat-schedule'

export async function POST(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    if (!viewer.canManageRoster || viewer.readOnly) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const form = await request.formData().catch(() => null)
    if (!form) return NextResponse.json({ error: 'Invalid retreat schedule.' }, { status: 400 })

    const retreatKey = form.get('retreatKey')
    const title = form.get('title')
    const location = form.get('location')
    if ((retreatKey !== null && (typeof retreatKey !== 'string' || !retreatKey)) ||
        typeof title !== 'string' || !title.trim() || title.trim().length > 120 ||
        (location !== null && (typeof location !== 'string' || location.trim().length > 160))) {
      return NextResponse.json({ error: 'Enter a retreat name and a valid location.' }, { status: 400 })
    }

    const blankSlip = form.get('blankSlipUrl')
    if (blankSlip !== null && (typeof blankSlip !== 'string' || blankSlip.length > 2048 ||
        (blankSlip.trim() && !blankSlipDownloadUrl(blankSlip)))) {
      return NextResponse.json({ error: 'Enter a valid HTTPS link for the blank permission slip.' }, { status: 400 })
    }

    const startsOn = parseRetreatDate(form.get('startsOn'))
    const endsOn = parseRetreatDate(form.get('endsOn'))
    const opensOn = parseRetreatDate(form.get('opensOn'))
    const closesOn = parseRetreatDate(form.get('closesOn'))
    if (!startsOn || !endsOn || !opensOn || !closesOn ||
        opensOn > closesOn || closesOn > startsOn || startsOn > endsOn) {
      return NextResponse.json({ error: 'Registration must open by the closing date and close by the retreat start date. The retreat end cannot be before the start.' }, { status: 400 })
    }

    const flyer = form.get('flyerPhoto')
    if (typeof flyer === 'string' || (flyer && flyer.size > RETREAT_FLYER_MAX_BYTES)) {
      return NextResponse.json({ error: 'Choose a JPG, PNG, or WebP flyer photo up to 4 MB.' }, { status: 400 })
    }
    const flyerPhoto = flyer && (flyer.name || flyer.size) ? new Uint8Array(await flyer.arrayBuffer()) : null
    const flyerContentType = flyerPhoto && retreatFlyerContentType(flyerPhoto)
    if (flyerPhoto && !flyerContentType) {
      return NextResponse.json({ error: 'The flyer photo must be a JPG, PNG, or WebP image.' }, { status: 400 })
    }

    const data = {
      title: title.trim(), location: location?.trim() || null, startsOn, endsOn, opensOn, closesOn,
      ...(blankSlip !== null && { blankSlipUrl: blankSlip.trim() || null }),
      ...(flyerPhoto && flyerContentType ? { flyerPhoto, flyerContentType, flyerUpdatedAt: new Date() } : {}),
    }
    if (retreatKey) {
      const result = await prisma.retreat.updateMany({ where: { id: retreatKey }, data })
      if (!result.count) return NextResponse.json({ error: 'Retreat not found.' }, { status: 404 })
      after(scheduleRetreatSheetSync)
    } else {
      await prisma.retreat.create({ data })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(error)
  }
}
