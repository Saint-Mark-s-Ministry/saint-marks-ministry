import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'
import { isPushNotificationCategory } from '@/lib/push-notification-categories'

export const GET = withAuth(async user => {
  const muted = await prisma.mutedPushCategory.findMany({
    where: { userId: user.id },
    select: { category: true },
  })
  return NextResponse.json({ mutedCategories: muted.map(row => row.category).filter(isPushNotificationCategory) })
})

export const PATCH = withAuth(async (user, request: Request) => {
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' ||
    !('category' in body) || !isPushNotificationCategory(body.category) ||
    !('enabled' in body) || typeof body.enabled !== 'boolean') {
    return NextResponse.json({ error: 'Choose a notification category and provide an enabled value.' }, { status: 400 })
  }

  const preference = { userId: user.id, category: body.category }
  if (body.enabled) {
    await prisma.mutedPushCategory.deleteMany({ where: preference })
  } else {
    await prisma.mutedPushCategory.createMany({ data: [preference], skipDuplicates: true })
  }
  return NextResponse.json({ category: body.category, enabled: body.enabled })
})
