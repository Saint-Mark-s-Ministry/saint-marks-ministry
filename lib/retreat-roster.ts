import { prisma } from '@/lib/prisma'
import { defaultRetreatAttendeeRole } from '@/lib/retreat-registration'

export async function getRetreatRoster(retreatKey: string) {
  const attendees = await prisma.retreatRegistration.findMany({
    where: { retreatKey },
    orderBy: [{ registeredAt: 'asc' }, { userId: 'asc' }],
    select: {
      userId: true, registeredAt: true, fullName: true, phone: true, shirtSize: true, crewneckSize: true,
      permissionSlipContentType: true, trackingCheckbox: true, paid: true, paymentAmount: true,
      paymentReceivedBy: true, paymentMethod: true, cabinAssignment: true, attendeeRole: true, attended: true,
      user: { select: { name: true, email: true, role: true } },
    },
  })
  return attendees.map(({ user, ...attendee }) => ({
    ...attendee,
    fullName: attendee.fullName || user.name || user.email,
    email: user.email,
    attendeeRole: attendee.attendeeRole || defaultRetreatAttendeeRole(user.role),
    paymentAmount: attendee.paymentAmount?.toFixed(2) ?? '',
    registeredAt: attendee.registeredAt.toISOString(),
  }))
}
