import { NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { blobUploadExtension } from '@/lib/blob-upload'
import { prisma } from '@/lib/prisma'
import { getRetreatViewer } from '@/lib/retreat-registration-access'

export async function GET(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    const params = new URL(request.url).searchParams
    const userId = params.get('userId') || viewer.user.id
    // Older roster links point to the original, now unscheduled retreat.
    const retreatKey = params.get('retreatKey') || 'servants-prep-retreat'
    if (!viewer.canManageRoster && (!viewer.isStudent || userId !== viewer.user.id)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const registration = await prisma.retreatRegistration.findUnique({
      where: { retreatKey_userId: { retreatKey, userId } },
      select: { permissionSlip: true, permissionSlipContentType: true },
    })
    if (!registration?.permissionSlip || !registration.permissionSlipContentType) {
      return NextResponse.json({ error: 'Permission slip not found.' }, { status: 404 })
    }
    const extension = blobUploadExtension(registration.permissionSlipContentType)
    return new Response(new Uint8Array(registration.permissionSlip), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="retreat-permission-slip.${extension}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    return handleApiError(error)
  }
}
