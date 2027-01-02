import type { Prisma } from '@prisma/client'

type RetreatDates = {
  startsOn: Date | null
  opensOn: Date | null
  closesOn: Date | null
}

const churchCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function retreatCalendarDay(now = new Date()) {
  const parts = Object.fromEntries(churchCalendar.formatToParts(now).map(({ type, value }) => [type, value]))
  return new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00.000Z`)
}

export function parseRetreatDate(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null
}

export function retreatRegistrationStatus(retreat: RetreatDates, today: Date) {
  if (!retreat.opensOn || !retreat.closesOn) return 'unscheduled'
  if (today < retreat.opensOn) return 'upcoming'
  return today <= retreat.closesOn ? 'open' : 'closed'
}

export function canAddRetreatSlip(retreat: RetreatDates, today: Date) {
  return !!retreat.startsOn && today < retreat.startsOn
}

export function retreatVisibility(viewer: { user: { id: string }; canManageRoster: boolean; isStudent: boolean }, today: Date): Prisma.RetreatWhereInput {
  if (viewer.canManageRoster) return {}
  if (!viewer.isStudent) return { opensOn: { lte: today }, closesOn: { gte: today } }
  return {
    opensOn: { lte: today },
    OR: [
      { closesOn: { gte: today } },
      {
        closesOn: { lt: today },
        startsOn: { gt: today },
        registrations: {
          some: { userId: viewer.user.id, fullName: { not: null }, permissionSlipContentType: null },
        },
      },
    ],
  }
}
