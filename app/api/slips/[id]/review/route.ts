import { NextResponse } from 'next/server'
import { RoleTag, SlipType } from '@prisma/client'
import { requireAuth } from '@/lib/auth-helpers'
import { canWriteBusinessData, getAuthorizationContext } from '@/lib/authorization'
import { handleApiError } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    const context = await getAuthorizationContext(user.id)
    if (!canWriteBusinessData(context) || context.roleTags.has(RoleTag.PRIEST) ||
      (!context.roleTags.has(RoleTag.SUPER_ADMIN) && !context.roleTags.has(RoleTag.SERVANTS_PREP_SERVANT))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const body: unknown = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || !('imageUrl' in body) || typeof body.imageUrl !== 'string' || !body.imageUrl) {
      return NextResponse.json({ error: 'Open the slip before verifying it.' }, { status: 400 })
    }

    const where = { id, type: SlipType.CONFESSION }
    // Match the file shown to the reviewer. A replacement gets a new URL.
    const updated = await prisma.studentSlip.updateMany({
      where: { ...where, imageUrl: body.imageUrl, reviewedAt: null },
      data: { reviewedAt: new Date(), reviewedBy: user.id },
    })
    if (updated.count === 0) {
      const slip = await prisma.studentSlip.findUnique({
        where,
        select: { imageUrl: true, reviewedAt: true },
      })
      if (!slip) return NextResponse.json({ error: 'Confession slip not found.' }, { status: 404 })
      if (slip.imageUrl !== body.imageUrl || !slip.reviewedAt) {
        return NextResponse.json({ error: 'The slip changed. Open the latest upload before verifying it.' }, { status: 409 })
      }
    }

    return NextResponse.json({ reviewed: true })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
