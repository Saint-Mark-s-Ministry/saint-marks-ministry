import { RegistrationStatus } from '@prisma/client'
import { getConfessionPeriods } from '@/lib/confession'
import { prisma } from '@/lib/prisma'

/** Use the same signed file shown in Application, scoped to the enrollment's starting year. */
export async function getConfessionMentorForms(
  year: { id: string; startDate: Date; endDate: Date },
  studentId?: string,
) {
  const scope = studentId ? { studentId } : {}
  const periodStart = getConfessionPeriods(year)[0]?.start ?? year.startDate
  const inYear = { gte: periodStart, lt: year.endDate }
  const [enrollments, annualForms] = await Promise.all([
    prisma.studentEnrollment.findMany({
      where: {
        ...scope,
        OR: [
          { academicYearId: year.id },
          { academicYearId: null, attendanceStartDate: inYear },
          { academicYearId: null, attendanceStartDate: null, enrolledAt: inYear },
        ],
      },
      select: {
        studentId: true,
        approvalFormUrl: true,
        student: {
          select: {
            createdFromRegistration: {
              where: { status: RegistrationStatus.APPROVED },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { approvalFormUrl: true },
            },
          },
        },
      },
    }),
    prisma.annualMentorInformation.findMany({
      where: { academicYearId: year.id, ...scope },
      select: { studentId: true },
    }),
  ])

  const urls = new Map<string, string | null>(annualForms.map(form => [form.studentId, null]))
  for (const enrollment of enrollments) {
    const url = enrollment.student.createdFromRegistration[0]?.approvalFormUrl ?? enrollment.approvalFormUrl
    if (url) urls.set(enrollment.studentId, url)
  }
  return Array.from(urls, ([studentId, url]) => ({ studentId, url }))
}
