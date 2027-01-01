import { recordAttendanceAudit } from "@/lib/attendance-audit"
import { after, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/auth-helpers"
import { canManageData } from "@/lib/roles"
import { AttendanceStatus } from "@prisma/client"
import { parseTimeString, handleApiError } from "@/lib/api-utils"
import { notifyAttendanceRecorded, notifyConductRemoval } from "@/lib/notifications"
import { formatDateUTC } from "@/lib/utils"

interface AttendanceRecord {
  studentId: string
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'
  arrivedAt?: string | null
  notes?: string | null
  conductRemoval?: boolean
  conductNote?: string | null
}

interface BatchRequest {
  lessonId: string
  records: AttendanceRecord[]
  expectedUserId?: string
  finalize?: boolean
}

// POST /api/attendance/batch - Save multiple attendance records in one request
export async function POST(request: Request) {
  try {
    const user = await requireAuth()

    // SUPER_ADMIN, PRIEST, and SERVANT_PREP can manage attendance
    if (!canManageData(user.role)) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      )
    }

    const body: BatchRequest = await request.json()
    if (body.expectedUserId !== undefined && body.expectedUserId !== user.id) {
      return NextResponse.json({ error: 'Your signed-in account changed. Reload attendance before saving.' }, { status: 403 })
    }
    if (body.finalize !== undefined && typeof body.finalize !== 'boolean') {
      return NextResponse.json({ error: 'Invalid attendance save mode' }, { status: 400 })
    }
    const { lessonId } = body
    let { records } = body

    if (!lessonId || !records || !Array.isArray(records)) {
      return NextResponse.json(
        { error: "Missing lessonId or records array" },
        { status: 400 }
      )
    }

    // Verify lesson exists
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId }
    })

    if (!lesson) {
      return NextResponse.json(
        { error: "Lesson not found" },
        { status: 404 }
      )
    }

    // Prevent editing attendance for future lessons
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const lessonDate = new Date(lesson.scheduledDate)
    lessonDate.setHours(0, 0, 0, 0)
    if (lessonDate > today) {
      return NextResponse.json(
        { error: "Cannot edit attendance before the lesson date" },
        { status: 400 }
      )
    }

    // Get existing attendance records for this lesson
    const existingRecords = await prisma.attendanceRecord.findMany({
      where: { lessonId },
      select: { id: true, studentId: true, conductRemoval: true }
    })

    const existingByStudent = new Map(
      existingRecords.map(r => [r.studentId, r.id])
    )

    const studentIdSet = records.map(r => r.studentId)

    // Late-start: students whose attendance start date is after this lesson's
    // date should have this lesson auto-excused as "joined later".
    const lessonDateValue = new Date(lesson.scheduledDate)
    const enrollmentsForStudents = await prisma.studentEnrollment.findMany({
      where: { studentId: { in: studentIdSet } },
      select: { studentId: true, attendanceStartDate: true, isAsyncStudent: true, isActive: true, status: true },
    })

    // Recheck active in-person enrollment for every save, including autosaves
    // from a page opened before a withdrawal or async approval.
    const eligibleForLesson = new Set(
      enrollmentsForStudents
        .filter(e => !e.isAsyncStudent && e.isActive && e.status === 'ACTIVE')
        .map(e => e.studentId)
    )
    const skippedStudentIds = records.filter(r => !eligibleForLesson.has(r.studentId)).map(r => r.studentId)
    records = records.filter(r => eligibleForLesson.has(r.studentId))
    const attendanceStartByStudent = new Map<string, Date | null>(
      enrollmentsForStudents.map(e => [e.studentId, e.attendanceStartDate])
    )

    // Expected absences covering this lesson's date, per student
    const coveringAbsences = await prisma.expectedAbsence.findMany({
      where: {
        studentId: { in: studentIdSet },
        startDate: { lte: lesson.scheduledDate },
        endDate: { gte: lesson.scheduledDate },
      },
      select: { id: true, studentId: true, reason: true, markAsNA: true },
    })
    const absenceByStudent = new Map(coveringAbsences.map(a => [a.studentId, a]))

    // Validate conduct removals: must have a non-empty note
    for (const record of records) {
      if (record.conductRemoval === true && (!record.conductNote || !record.conductNote.trim())) {
        return NextResponse.json(
          { error: `A reason is required when removing a student from a lesson` },
          { status: 400 }
        )
      }
    }

    // Separate into creates and updates
    const toCreate: Array<{
      lessonId: string
      studentId: string
      status: AttendanceStatus
      arrivedAt: Date | null
      notes: string | null
      recordedBy: string
      conductRemoval: boolean
      conductNote: string | null
      notEnrolledYet: boolean
      expectedAbsenceId: string | null
      expectedAbsenceNA: boolean
    }> = []

    const toUpdate: Array<{
      id: string
      studentId: string
      status: AttendanceStatus
      arrivedAt: Date | null
      notes: string | null
      conductRemoval: boolean
      conductNote: string | null
      notEnrolledYet: boolean
      expectedAbsenceId: string | null
      expectedAbsenceNA: boolean
    }> = []

    for (const record of records) {
      const existingId = existingByStudent.get(record.studentId)
      // Parse arrivedAt using utility function
      const arrivedAt = parseTimeString(record.arrivedAt)
      const conductRemoval = record.conductRemoval === true
      const conductNote = conductRemoval ? (record.conductNote || null) : null

      let status: AttendanceStatus = record.status as AttendanceStatus
      let notes = record.notes || null
      let notEnrolledYet = false
      let expectedAbsenceId: string | null = null
      let expectedAbsenceNA = false

      if (!conductRemoval) {
        const startDate = attendanceStartByStudent.get(record.studentId)
        const absence = absenceByStudent.get(record.studentId)
        if (
          startDate &&
          lessonDateValue < startDate &&
          (status === AttendanceStatus.ABSENT || status === AttendanceStatus.EXCUSED)
        ) {
          // Lesson predates the student's start date — auto-excuse (N/A), not counted.
          // Present/Late are left untouched so an explicit attendance is respected;
          // re-saving an already-N/A (EXCUSED) record keeps the flag.
          status = AttendanceStatus.EXCUSED
          notEnrolledYet = true
        } else if (
          absence &&
          (status === AttendanceStatus.ABSENT || status === AttendanceStatus.EXCUSED)
        ) {
          // Covered by a planned/expected absence — link it and carry the reason.
          // Absent stays Absent (counts against the rate) until manually excused.
          // Excused under an N/A absence is shown as N/A and excluded from the rate.
          expectedAbsenceId = absence.id
          expectedAbsenceNA = absence.markAsNA && status === AttendanceStatus.EXCUSED
          if (!notes) notes = absence.reason
        }
      }

      if (existingId) {
        toUpdate.push({
          id: existingId,
          studentId: record.studentId,
          status,
          arrivedAt,
          notes,
          conductRemoval,
          conductNote,
          notEnrolledYet,
          expectedAbsenceId,
          expectedAbsenceNA,
        })
      } else {
        toCreate.push({
          lessonId,
          studentId: record.studentId,
          status,
          arrivedAt,
          notes,
          recordedBy: user.id,
          conductRemoval,
          conductNote,
          notEnrolledYet,
          expectedAbsenceId,
          expectedAbsenceNA,
        })
      }
    }

    const savedAt = new Date()

    // Execute batch operations in a transaction
    await prisma.$transaction(async (tx) => {
      // Batch create new records
      if (toCreate.length > 0) {
        await tx.attendanceRecord.createMany({
          data: toCreate.map(record => ({ ...record, updatedAt: savedAt }))
        })
      }

      // Batch update existing records
      if (toUpdate.length > 0) {
        // Group simple status-only updates (no arrivedAt, notes, or conductRemoval)
        const updateGroups = new Map<string, typeof toUpdate>()
        const complexUpdates: typeof toUpdate = []

        for (const update of toUpdate) {
          if (
            update.arrivedAt === null &&
            update.notes === null &&
            !update.conductRemoval &&
            !update.notEnrolledYet &&
            !update.expectedAbsenceId
          ) {
            // Simple status-only updates can be grouped
            if (!updateGroups.has(update.status)) {
              updateGroups.set(update.status, [])
            }
            updateGroups.get(update.status)!.push(update)
          } else {
            // Complex updates need individual handling
            complexUpdates.push(update)
          }
        }

        // Execute grouped updates (clears conduct removal / absence flags when not flagged)
        for (const [status, groupedRecords] of updateGroups) {
          if (groupedRecords.length > 0) {
            await tx.attendanceRecord.updateMany({
              where: { id: { in: groupedRecords.map(r => r.id) } },
              data: { recordedBy: user.id, updatedAt: savedAt, status: status as AttendanceStatus, arrivedAt: null, notes: null, conductRemoval: false, conductNote: null, notEnrolledYet: false, expectedAbsenceId: null, expectedAbsenceNA: false }
            })
          }
        }

        // Execute individual complex updates
        for (const update of complexUpdates) {
          await tx.attendanceRecord.update({
            where: { id: update.id },
            data: {
              recordedBy: user.id,
              updatedAt: savedAt,
              status: update.status,
              arrivedAt: update.arrivedAt,
              notes: update.notes,
              conductRemoval: update.conductRemoval,
              conductNote: update.conductNote,
              notEnrolledYet: update.notEnrolledYet,
              expectedAbsenceId: update.expectedAbsenceId,
              expectedAbsenceNA: update.expectedAbsenceNA,
            }
          })
        }
      }
    })

    await recordAttendanceAudit({ actorUserId: user.id, action: 'attendance.prep.save',
      entityType: 'Lesson', entityId: lessonId, targetName: lesson.title,
      attendanceDate: lesson.scheduledDate, personIds: records.map(r => r.studentId) })

    const conductRemovals = records.filter(r => r.conductRemoval === true &&
      !existingRecords.find(existing => existing.studentId === r.studentId)?.conductRemoval)
    const sendSummary = body.finalize !== false && records.length > 0
    if (sendSummary || conductRemovals.length > 0) {
      after(async () => {
        try {
          const students = await prisma.user.findMany({
            where: { id: { in: records.map(r => r.studentId) } },
            select: { id: true, name: true },
          })
          const names = new Map(students.map(student => [student.id, student.name]))
          const deliveries = conductRemovals.map(removal => notifyConductRemoval({
            studentId: removal.studentId,
            studentName: names.get(removal.studentId) || 'Student',
            lessonTitle: lesson.title,
            conductNote: removal.conductNote || '',
            removedByName: user.name || 'Admin',
          }))
          if (sendSummary) deliveries.push(notifyAttendanceRecorded({
            lessonId,
            lessonTitle: lesson.title,
            lessonDate: formatDateUTC(lesson.scheduledDate, { month: 'numeric', day: 'numeric', year: 'numeric' }),
            studentRecords: [...toCreate, ...toUpdate].map(record => ({
              studentId: record.studentId,
              studentName: names.get(record.studentId) || 'Student',
              status: record.status,
            })),
          }))
          const results = await Promise.allSettled(deliveries)
          if (results.some(result => result.status === 'rejected')) {
            console.error('A Prep attendance notification failed to send')
          }
        } catch (error) {
          console.error('Prep attendance notification error:', error)
        }
      })
    }

    return NextResponse.json({
      success: true,
      created: toCreate.length,
      updated: toUpdate.length,
      skippedStudentIds,
      lastSavedBy: records.length ? { savedAt: savedAt.toISOString(), recorder: { id: user.id, name: user.name ?? null } } : null,
    })
  } catch (error: unknown) {
    console.error('Batch attendance save error:', error)
    return handleApiError(error)
  }
}
