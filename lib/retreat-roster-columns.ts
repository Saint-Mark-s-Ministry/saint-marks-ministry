import { formatDateUTC } from '@/lib/utils'
import type { getRetreatRoster } from '@/lib/retreat-roster'

export type Attendee = Awaited<ReturnType<typeof getRetreatRoster>>[number]

export const columns = [
  ['fullName', 'Name'],
  ['permissionSlipContentType', 'Permission slip'],
  ['paid', 'Paid'],
  ['paymentAmount', 'Amount'],
  ['cabinAssignment', 'Cabin'],
  ['attended', 'Attendance'],
  ['attendeeRole', 'Role'],
  ['shirtSize', 'Shirt'],
  ['crewneckSize', 'Crewneck'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['paymentReceivedBy', 'Received by'],
  ['paymentMethod', 'Method'],
  ['trackingCheckbox', 'Column 14'],
  ['registeredAt', 'Registered (UTC)'],
] as const

export type Column = typeof columns[number][0]

export function cellText(attendee: Attendee, column: Column) {
  switch (column) {
    case 'permissionSlipContentType':
      if (attendee.permissionSlipContentType) return 'Uploaded'
      return attendee.attendeeRole === 'Student' ? 'Pending' : 'Not required'
    case 'attended': return attendee.attended ? 'Present' : 'Unmarked'
    case 'trackingCheckbox': return attendee.trackingCheckbox ? 'Yes' : 'No'
    case 'registeredAt': return formatDateUTC(attendee.registeredAt, { weekday: undefined })
    default: return attendee[column] || ''
  }
}
