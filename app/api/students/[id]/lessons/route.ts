import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { excludeAsyncLessonRecords } from "@/lib/attendance-utils"
import { getAuthorizationContext, scopeAllows } from "@/lib/authorization"

// GET /api/students/[id]/lessons - Get lessons for a student with their attendance
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: studentId } = await params

    // A student may read their own lessons. Anyone else needs current Prep
    // student scope (staff, or this student's mentor), re-derived from the
    // database. Checking only the STUDENT role let any other signed-in account,
    // including a self-registered parent, read any student's attendance.
    if (session.user.id !== studentId) {
      const access = await getAuthorizationContext(session.user.id)
      if (access.disabled || !scopeAllows(access.prepStudentScope, studentId)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
    }

    // Get student's enrollment to determine year level
    const enrollment = await prisma.studentEnrollment.findUnique({
      where: { studentId },
      select: {
        yearLevel: true,
        isActive: true,
        isAsyncStudent: true
      }
    })

    if (!enrollment || !enrollment.isActive) {
      return NextResponse.json({ error: "Student not enrolled" }, { status: 404 })
    }

    // Build lesson filter based on year level
    // Year 1 students: Only see active academic year lessons
    // Year 2 and async students: See lessons from all academic years
    const lessonWhereClause: Record<string, unknown> = {
      status: { notIn: ['CANCELLED', 'NO_CLASS'] },
      isExamDay: false
    }

    if (!enrollment.isAsyncStudent && enrollment.yearLevel === 'YEAR_1') {
      // Year 1 students only see current academic year
      const activeAcademicYear = await prisma.academicYear.findFirst({
        where: { isActive: true },
        select: { id: true }
      })

      if (!activeAcademicYear) {
        return NextResponse.json({ error: "No active academic year" }, { status: 404 })
      }

      lessonWhereClause.academicYearId = activeAcademicYear.id
    }
    // Year 2 students see all lessons (no academicYearId filter)

    // Get lessons, excluding cancelled and exam days
    const lessons = await prisma.lesson.findMany({
      where: lessonWhereClause,
      include: {
        examSection: {
          select: {
            id: true,
            name: true,
            displayName: true
          }
        },
        academicYear: {
          select: {
            id: true,
            name: true,
            isActive: true
          }
        },
        resources: {
          orderBy: {
            createdAt: 'asc'
          }
        },
        attendanceRecords: {
          where: {
            studentId: studentId,
            // Async enrollment exempts all prep lessons, including historical records and slips.
            ...excludeAsyncLessonRecords([{ ...enrollment, studentId }]),
          },
          select: {
            id: true,
            status: true,
            arrivedAt: true,
            notes: true,
            conductRemoval: true,
            notEnrolledYet: true,
            expectedAbsenceNA: true,
          }
        }
      },
      orderBy: {
        scheduledDate: 'desc'
      },
      take: 100 // Limit to recent 100 lessons
    })

    // Transform the data to include attendance status
    const lessonsWithAttendance = lessons.map(lesson => ({
      id: lesson.id,
      title: lesson.title,
      subtitle: lesson.subtitle,
      speaker: lesson.speaker,
      description: lesson.description,
      scheduledDate: lesson.scheduledDate,
      lessonNumber: lesson.lessonNumber,
      status: lesson.status,
      examSection: lesson.examSection,
      academicYear: lesson.academicYear,
      resources: lesson.resources,
      attendance: enrollment.isAsyncStudent ? null : lesson.attendanceRecords[0] || null, // Student can only have one attendance record per lesson
      // Keep the existing response field; current async status applies to every lesson.
      asyncPeriod: enrollment.isAsyncStudent,
    }))

    return NextResponse.json(lessonsWithAttendance)
  } catch (error: unknown) {
    console.error('Failed to fetch student lessons:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch lessons" },
      { status: 500 }
    )
  }
}
