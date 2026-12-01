import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { handleApiError } from "@/lib/api-utils"
import { recordAuditEvent } from "@/lib/audit"
import { canLeadAlhanClass, canViewAlhanClass } from "@/lib/alhan-access"
import { badRequest, forbidden, loadAlhanAccess } from "@/lib/alhan-api"

// Alhan roster. Enrollment references an existing SundaySchoolChild; it never
// creates a child, and it never reads or changes the child's Sunday School
// class or placement. Guardian contact is intentionally not returned here.

type Ctx = { params: Promise<{ id: string }> }

const childSelect = {
  id: true,
  firstName: true,
  lastName: true,
  level: true,
  photoUrl: true,
} as const

async function loadClass(id: string) {
  return prisma.alhanClass.findUnique({
    where: { id },
    select: { id: true, status: true, sundaySchoolYearId: true },
  })
}

// GET /api/alhan/classes/[id]/children — anyone assigned to the group
export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params
    const target = await loadClass(id)
    const { access } = await loadAlhanAccess(target?.sundaySchoolYearId)
    if (!target || !canViewAlhanClass(access, id)) return forbidden()

    const enrollments = await prisma.alhanEnrollment.findMany({
      where: { classId: id, endedAt: null },
      select: { id: true, startedAt: true, child: { select: childSelect } },
      orderBy: [{ child: { lastName: "asc" } }, { child: { firstName: "asc" } }],
    })
    return NextResponse.json(
      enrollments.map((e) => ({ enrollmentId: e.id, enrolledAt: e.startedAt, ...e.child }))
    )
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// POST /api/alhan/classes/[id]/children  { childId } — group leaders
export async function POST(request: Request, { params }: Ctx) {
  try {
    const { id } = await params
    const target = await loadClass(id)
    const { user, access } = await loadAlhanAccess(target?.sundaySchoolYearId)
    // Check the destination: leading some other group is not enough.
    if (!target || !canLeadAlhanClass(access, id)) return forbidden()
    if (target.status !== "ACTIVE") return badRequest("Archived Alhan groups cannot take new children")

    const body = await request.json()
    const childId = typeof body.childId === "string" ? body.childId : ""
    if (!childId) return badRequest("childId is required")

    const child = await prisma.sundaySchoolChild.findUnique({
      where: { id: childId },
      select: { id: true, isActive: true, status: true },
    })
    if (!child || !child.isActive || child.status !== "ACTIVE") {
      return NextResponse.json({ error: "Child not found" }, { status: 404 })
    }

    const existing = await prisma.alhanEnrollment.findFirst({
      where: { childId, sundaySchoolYearId: target.sundaySchoolYearId, endedAt: null },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ error: "That child is already in an Alhan group this year" }, { status: 409 })
    }

    let enrollment
    try {
      enrollment = await prisma.alhanEnrollment.create({
        data: {
          classId: id,
          childId,
          sundaySchoolYearId: target.sundaySchoolYearId,
          addedById: user.id,
        },
        select: { id: true, startedAt: true, child: { select: childSelect } },
      })
    } catch (error: unknown) {
      // The partial unique index closes the race between the check above and
      // a concurrent enrollment.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json({ error: "That child is already in an Alhan group this year" }, { status: 409 })
      }
      throw error
    }

    await recordAuditEvent({
      actorUserId: user.id,
      action: "ALHAN_CHILD_ENROLLED",
      entityType: "AlhanEnrollment",
      entityId: enrollment.id,
      result: "SUCCESS",
      metadata: { classId: id, childId },
    })
    return NextResponse.json(
      { enrollmentId: enrollment.id, enrolledAt: enrollment.startedAt, ...enrollment.child },
      { status: 201 }
    )
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// DELETE /api/alhan/classes/[id]/children?childId=... — group leaders
export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const { id } = await params
    const target = await loadClass(id)
    const { user, access } = await loadAlhanAccess(target?.sundaySchoolYearId)
    if (!target || !canLeadAlhanClass(access, id)) return forbidden()

    const childId = new URL(request.url).searchParams.get("childId")
    if (!childId) return badRequest("childId is required")

    const result = await prisma.alhanEnrollment.updateMany({
      where: { classId: id, childId, endedAt: null },
      data: { endedAt: new Date(), endedById: user.id, endReason: "Removed from Alhan group" },
    })
    if (result.count === 0) return NextResponse.json({ success: true, action: "not-enrolled" })

    await recordAuditEvent({
      actorUserId: user.id,
      action: "ALHAN_CHILD_REMOVED",
      entityType: "AlhanEnrollment",
      entityId: null,
      result: "SUCCESS",
      metadata: { classId: id, childId },
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
