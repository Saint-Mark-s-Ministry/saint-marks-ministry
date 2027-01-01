import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/api-utils'
import { getAuthorizationContext, scopeIdWhere } from '@/lib/authorization'
import { lookupVisitationAddresses } from '@/lib/visitation-addresses'
import { prisma } from '@/lib/prisma'
import { familyDetailOverrides } from '@/lib/sunday-school-family'

// Sunday School mode. Addresses stay under the guarded children namespace.
export const GET = withAuth(async (user) => {
  const context = await getAuthorizationContext(user.id)
  if (context.disabled || context.sundaySchoolClassScope.kind === 'none') throw new Error('Forbidden')
  const children = await prisma.sundaySchoolChild.findMany({
    where: {
      isActive: true,
      class: {
        isActive: true,
        ...scopeIdWhere(context.sundaySchoolClassScope),
        ...(context.sundaySchoolYearId
          ? { sundaySchoolYearId: context.sundaySchoolYearId }
          : { academicYear: { isActive: true } }),
      },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      familyDetailsOverrides: true,
      class: { select: { id: true, name: true } },
      family: { select: { homeAddress: true } },
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  })
  const roster = children.flatMap((child) => {
    if (!child.class) return []
    const overrides = familyDetailOverrides(child.familyDetailsOverrides)
    const homeAddress = child.family
      ? Object.hasOwn(overrides, 'homeAddress')
        ? (overrides.homeAddress ?? null)
        : child.family.homeAddress
      : null
    return [
      {
        id: child.id,
        firstName: child.firstName,
        lastName: child.lastName,
        classId: child.class.id,
        className: child.class.name,
        homeAddress,
      },
    ]
  })
  const points = await lookupVisitationAddresses(
    roster.flatMap((child) => (child.homeAddress ? [child.homeAddress] : [])),
  )
  return NextResponse.json(
    {
      viewerId: user.id,
      children: roster.map((child) => {
        const point = child.homeAddress && points.get(child.homeAddress)
        return point ? { ...child, point } : child
      }),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
})
