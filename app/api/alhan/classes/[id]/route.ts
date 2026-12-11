import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { handleApiError } from "@/lib/api-utils"
import { recordAuditEvent } from "@/lib/audit"
import { canLeadAlhanClass, canManageAlhanGroups, canViewAlhanClass } from "@/lib/alhan-access"
import { alhanClassSelect, alhanPersonSelect, badRequest, forbidden, loadAlhanAccess } from "@/lib/alhan-api"

type Ctx = { params: Promise<{ id: string }> }

async function loadClass(id: string) {
  return prisma.alhanClass.findUnique({ where: { id }, select: alhanClassSelect })
}

// GET /api/alhan/classes/[id]
export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params
    const target = await loadClass(id)
    // Authorize against the class's own year, so a past-year group is not
    // reachable with this year's assignment.
    const { access } = await loadAlhanAccess(target?.sundaySchoolYearId)
    // Same answer for "missing" and "not yours": do not reveal which ids exist.
    if (!target || !canViewAlhanClass(access, id)) return forbidden()

    const assignments = await prisma.alhanServantAssignment.findMany({
      where: { classId: id, endedAt: null },
      select: { id: true, authority: true, user: { select: alhanPersonSelect } },
      orderBy: { assignedAt: "asc" },
    })
    return NextResponse.json({ ...target, assignments })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// PATCH /api/alhan/classes/[id]  { name?, description? } — group leaders
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params
    const target = await loadClass(id)
    const { user, access } = await loadAlhanAccess(target?.sundaySchoolYearId)
    if (!target || !canLeadAlhanClass(access, id)) return forbidden()
    if (target.status !== "ACTIVE") return badRequest("Archived Alhan groups cannot be edited")

    const body = await request.json()
    const data: { name?: string; description?: string | null } = {}
    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : ""
      if (!name || name.length > 120) return badRequest("name must be 1-120 characters")
      data.name = name
    }
    if (body.description !== undefined) {
      data.description = typeof body.description === "string" && body.description.trim() ? body.description.trim() : null
    }
    if (Object.keys(data).length === 0) return badRequest("Nothing to update")

    if (data.name && data.name !== target.name) {
      const duplicate = await prisma.alhanClass.findUnique({
        where: { sundaySchoolYearId_name: { sundaySchoolYearId: target.sundaySchoolYearId, name: data.name } },
        select: { id: true },
      })
      if (duplicate) return NextResponse.json({ error: "An Alhan group with that name already exists" }, { status: 409 })
    }

    const updated = await prisma.alhanClass.update({ where: { id }, data, select: alhanClassSelect })
    await recordAuditEvent({
      actorUserId: user.id,
      action: "ALHAN_CLASS_UPDATED",
      entityType: "AlhanClass",
      entityId: id,
      result: "SUCCESS",
      metadata: { fields: Object.keys(data) },
    })
    return NextResponse.json(updated)
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// DELETE /api/alhan/classes/[id] — archives the group and ends its roster and
// staffing. Administrators and program leaders only; history is retained.
export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params
    const target = await loadClass(id)
    const { user, access } = await loadAlhanAccess(target?.sundaySchoolYearId)
    if (!target || !canManageAlhanGroups(access)) return forbidden()
    if (target.status === "ARCHIVED") return NextResponse.json({ success: true, action: "already-archived" })

    const now = new Date()
    await prisma.$transaction([
      prisma.alhanClass.update({ where: { id }, data: { status: "ARCHIVED" } }),
      prisma.alhanEnrollment.updateMany({
        where: { classId: id, endedAt: null },
        data: { endedAt: now, endedById: user.id, endReason: "Group archived" },
      }),
      prisma.alhanServantAssignment.updateMany({
        where: { classId: id, endedAt: null },
        data: { endedAt: now, endedById: user.id, endReason: "Group archived" },
      }),
    ])
    await recordAuditEvent({
      actorUserId: user.id,
      action: "ALHAN_CLASS_ARCHIVED",
      entityType: "AlhanClass",
      entityId: id,
      result: "SUCCESS",
    })
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
