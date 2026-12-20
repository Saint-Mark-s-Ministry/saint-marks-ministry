/**
 * Confession tracking: every student must confess at least once per 2-month
 * period, documented by a signed slip that staff verify.
 *
 * Periods run in 2-month batches from the first of the academic year's start
 * month (e.g. Sep–Oct, Nov–Dec, …). The period a student joins in is covered
 * by their registration. A submitted annual mentor form covers the first
 * eligible period of the year it belongs to.
 */

export type ConfessionPeriodStatus =
  | 'na'           // before the student joined
  | 'registration' // covered by the registration form
  | 'mentor-form'  // covered by the annual mentor form
  | 'verified'     // signed slip verified by staff
  | 'pending'      // uploaded by a student, awaiting verification
  | 'missing'      // period ended with no slip
  | 'due'          // current period, no slip yet
  | 'upcoming'     // period hasn't started

export interface ConfessionPeriod {
  start: Date
  end: Date // exclusive
}

export function getConfessionPeriods(year: { startDate: Date | string; endDate: Date | string }): ConfessionPeriod[] {
  const first = new Date(year.startDate)
  const end = new Date(year.endDate)
  const periods: ConfessionPeriod[] = []
  for (let m = first.getUTCMonth(); ; m += 2) {
    const start = new Date(Date.UTC(first.getUTCFullYear(), m, 1))
    if (!(start < end)) break // also stops on invalid dates
    periods.push({ start, end: new Date(Date.UTC(first.getUTCFullYear(), m + 2, 1)) })
  }
  return periods
}

/**
 * When a student's program started: their late-start date, else their academic
 * year's start, else when they were enrolled. enrolledAt isn't preferred because
 * most existing accounts were bulk-created months after their year began; students
 * who join mid-year get a late-start date (attendance needs it too).
 */
export function getStudentStart(enrollment: {
  attendanceStartDate?: Date | string | null
  academicYear?: { startDate: Date | string } | null
  enrolledAt: Date | string
}): Date {
  return new Date(enrollment.attendanceStartDate ?? enrollment.academicYear?.startDate ?? enrollment.enrolledAt)
}

/** A form covers the first period the student was enrolled for in its academic year. */
export function getMentorFormPeriodStart(periods: ConfessionPeriod[], studentStart: Date): number | undefined {
  return periods.find(period => studentStart < period.end)?.start.getTime()
}

export function getConfessionPeriodStatus(
  period: ConfessionPeriod,
  studentStart: Date,
  slip: { reviewedAt: string | Date | null } | undefined,
  now: Date = new Date(),
  mentorFormPeriodStart?: number,
): ConfessionPeriodStatus {
  if (slip) return slip.reviewedAt ? 'verified' : 'pending'
  if (period.end <= studentStart) return 'na'
  if (period.start <= now && period.start.getTime() === mentorFormPeriodStart) return 'mentor-form'
  if (period.start <= studentStart) return 'registration'
  if (period.start > now) return 'upcoming'
  return period.end <= now ? 'missing' : 'due'
}

export function formatConfessionPeriod(period: ConfessionPeriod): string {
  const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
  const last = new Date(period.end.getTime() - 1)
  return `${month(period.start)}–${month(last)} ${last.getUTCFullYear()}`
}

/**
 * The blank confession slip students print and take to their father of
 * confession. A read-only preview of the ministry's Google Doc, so students can
 * view and print it but never land in its editor.
 */
export const CONFESSION_SLIP_TEMPLATE_URL =
  'https://docs.google.com/document/d/1yZ5PaSArl0-4juGydc8M1D5LshmQkFImd3rMpPmBKw0/preview'

/**
 * Whether a student may upload their own slip for a period, judged by the
 * period's status *ignoring* any slip already on file: only a period that is
 * open now or already ended. Periods covered by a form, periods before
 * they joined, and future periods need no slip. Replacing an existing slip is
 * decided separately (students may replace their own uploads while pending).
 */
export function canStudentUploadConfessionSlip(statusWithoutSlip: ConfessionPeriodStatus): boolean {
  return statusWithoutSlip === 'due' || statusWithoutSlip === 'missing'
}
