import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { handleApiError } from "@/lib/api-utils"
import { recordAuditEvent } from "@/lib/audit"
import { canManageAlhanGroups, visibleAlhanClassWhere } from "@/lib/alhan-access"
import { alhanClassSelect, badRequest, forbidden, loadAlhanAccess } from "@/lib/alhan-api"

// Alhan ministry. Authority comes from AlhanServantAssignment, never from a
// prep or Sunday School role. See docs/alhan.md.

// GET /api/alhan/classes?yearId=...
export async function GET(request: Request) {
  try {
    const { access } = await loadAlhanAccess(new URL(request.url).searchParams.get("yearId"))
    if (!access.canRead || !access.yearId) return forbidden()

    const classes = await prisma.alhanClass.findMany({
      where: { sundaySchoolYearId: access.yearId, ...visibleAlhanClassWhere(access) },
      select: {
        ...alhanClassSelect,
        _count: { select: { enrollments: { where: { endedAt: null } } } },
      },
      orderBy: { name: "asc" },
    })
    return NextResponse.json(
      classes.map(({ _count, ...cls }) => ({ ...cls, childCount: _count.enrollments }))
    )
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// POST /api/alhan/classes  { name, description? } — administrators and program leaders
export async function POST(request: Request) {
  try {
    const { user, access } = await loadAlhanAccess()
    if (!canManageAlhanGroups(access)) return forbidden()
    if (!access.yearId) return badRequest("No open Sunday School year. Open one before creating Alhan groups.")

    const body = await request.json()
    const name = typeof body.name === "string" ? body.name.trim() : ""
    const description = typeof body.description === "string" ? body.description.trim() : ""
    if (!name || name.length > 120) return badRequest("name is required (120 characters max)")

    const duplicate = await prisma.alhanClass.findUnique({
      where: { sundaySchoolYearId_name: { sundaySchoolYearId: access.yearId, name } },
      select: { id: true },
    })
    if (duplicate) return NextResponse.json({ error: "An Alhan group with that name already exists" }, { status: 409 })

    const created = await prisma.alhanClass.create({
      data: {
        sundaySchoolYearId: access.yearId,
        name,
        description: description || null,
        createdById: user.id,
      },
      select: alhanClassSelect,
    })
    await recordAuditEvent({
      actorUserId: user.id,
      action: "ALHAN_CLASS_CREATED",
      entityType: "AlhanClass",
      entityId: created.id,
      result: "SUCCESS",
      metadata: { name },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
