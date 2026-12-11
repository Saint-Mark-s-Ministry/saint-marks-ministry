import { NextResponse } from "next/server"
import { AlhanAuthority, Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { handleApiError } from "@/lib/api-utils"
import { recordAuditEvent } from "@/lib/audit"
import { canBeAssignedToAlhan } from "@/lib/roles"
import { canAssignAlhan, canManageAlhanGroups, canViewAlhanClass } from "@/lib/alhan-access"
import { alhanPersonSelect, badRequest, forbidden, loadAlhanAccess, notFound } from "@/lib/alhan-api"

// Who serves or leads what in Alhan. This table is the only thing that grants
// Alhan authority — not a prep role, not a Sunday School assignment.
//
//   classId set  -> SERVANT or LEADER of that one group
//   classId null -> program-wide LEADER (administrators appoint these)

const assignmentSelect = {
  id: true,
  authority: true,
  classId: true,
  sundaySchoolYearId: true,
  user: { select: alhanPersonSelect },
} as const

// GET /api/alhan/assignments?classId=...   (omit classId for program-wide leaders)
export async function GET(request: Request) {
  try {
    const classId = new URL(request.url).searchParams.get("classId")
    const target = classId
      ? await prisma.alhanClass.findUnique({ where: { id: classId }, select: { sundaySchoolYearId: true } })
      : null
    const { access } = await loadAlhanAccess(target?.sundaySchoolYearId)

    if (classId) {
      if (!target || !canViewAlhanClass(access, classId)) return forbidden()
    } else if (!canManageAlhanGroups(access) || !access.yearId) {
      return forbidden()
    }

    const assignments = await prisma.alhanServantAssignment.findMany({
      where: { classId: classId ?? null, endedAt: null, ...(classId ? {} : { sundaySchoolYearId: access.yearId! }) },
      select: assignmentSelect,
      orderBy: { assignedAt: "asc" },
    })
    return NextResponse.json(assignments)
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// POST /api/alhan/assignments  { userId, authority, classId? }
export async function POST(request: Request) {
  try {
    const body = await request.json()
    const userId = typeof body.userId === "string" ? body.userId : ""
    const authority = body.authority as AlhanAuthority
    const classId = typeof body.classId === "string" && body.classId ? body.classId : null

    if (!userId) return badRequest("userId is required")
    if (!Object.values(AlhanAuthority).includes(authority)) {
      return badRequest(`authority must be one of: ${Object.values(AlhanAuthority).join(", ")}`)
    }
    if (!classId && authority !== AlhanAuthority.LEADER) {
      return badRequest("A program-wide assignment is always a leader")
    }

    let yearId: string | null | undefined
    let archived = false
    if (classId) {
      const target = await prisma.alhanClass.findUnique({
        where: { id: classId },
        select: { sundaySchoolYearId: true, status: true },
      })
      if (!target) return notFound("Alhan group")
      yearId = target.sundaySchoolYearId
      archived = target.status !== "ACTIVE"
    }

    const { user: actor, access } = await loadAlhanAccess(yearId)
    // Check authority over the destination scope before saying anything about it.
    if (!canAssignAlhan(access, { classId, authority })) return forbidden()
    if (classId && archived) return badRequest("Archived Alhan groups cannot receive assignments")
    if (!access.yearId) return badRequest("No open Sunday School year")

    const assignee = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, isDisabled: true },
    })
    if (!assignee) return notFound("User")
    if (assignee.isDisabled) return badRequest("Disabled users cannot be assigned")
    if (!canBeAssignedToAlhan(assignee.role)) {
      return badRequest("Students and parents cannot be assigned to Alhan")
    }

    const existing = await prisma.alhanServantAssignment.findFirst({
      where: { userId, sundaySchoolYearId: access.yearId, classId, endedAt: null },
      select: { id: true, authority: true },
    })
    if (existing?.authority === authority) {
      return NextResponse.json({ error: "That person already has this assignment" }, { status: 409 })
    }

    let created
    try {
      created = await prisma.$transaction(async (tx) => {
        // A change of authority closes the old row so history is preserved.
        if (existing) {
          await tx.alhanServantAssignment.update({
            where: { id: existing.id },
            data: { endedAt: new Date(), endedById: actor.id, endReason: "Authority changed" },
          })
        }
        return tx.alhanServantAssignment.create({
          data: { userId, sundaySchoolYearId: access.yearId!, classId, authority, assignedById: actor.id },
          select: assignmentSelect,
        })
      })
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json({ error: "That person already has this assignment" }, { status: 409 })
      }
      throw error
    }

    await recordAuditEvent({
      actorUserId: actor.id,
      action: "ALHAN_ASSIGNMENT_CREATED",
      entityType: "AlhanServantAssignment",
      entityId: created.id,
      result: "SUCCESS",
      metadata: { userId, authority, classId },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// DELETE /api/alhan/assignments?id=...
export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id")
    if (!id) return badRequest("id is required")

    const assignment = await prisma.alhanServantAssignment.findUnique({
      where: { id },
      select: { id: true, classId: true, authority: true, sundaySchoolYearId: true, endedAt: true },
    })
    const { user: actor, access } = await loadAlhanAccess(assignment?.sundaySchoolYearId)
    if (!assignment || !canAssignAlhan(access, assignment)) return forbidden()
    if (assignment.endedAt) return NextResponse.json({ success: true, action: "already-ended" })

    await prisma.alhanServantAssignment.update({
      where: { id },
      data: { endedAt: new Date(), endedById: actor.id, endReason: "Removed from assignment" },
    })
    await recordAuditEvent({
      actorUserId: actor.id,
      action: "ALHAN_ASSIGNMENT_ENDED",
      entityType: "AlhanServantAssignment",
      entityId: id,
      result: "SUCCESS",
      metadata: { classId: assignment.classId, authority: assignment.authority },
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
