import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { handleApiError } from "@/lib/api-utils"
import { badRequest, forbidden, loadAlhanAccess } from "@/lib/alhan-api"

// Lets an Alhan leader find an EXISTING child profile to enroll, so Alhan
// never needs Sunday School access (and never creates a duplicate profile).
// Returns names, grade level and a photo only — no guardian or contact data.

// GET /api/alhan/children/search?q=...
export async function GET(request: Request) {
  try {
    const { access } = await loadAlhanAccess()
    const canEnroll = access.isAdmin || access.isProgramLeader || access.leaderClassIds.size > 0
    if (!canEnroll || !access.yearId) return forbidden()

    const q = (new URL(request.url).searchParams.get("q") ?? "").trim()
    if (q.length < 2) return badRequest("Search needs at least 2 characters")

    const terms = q.split(/\s+/).slice(0, 3)
    const children = await prisma.sundaySchoolChild.findMany({
      where: {
        isActive: true,
        status: "ACTIVE",
        AND: terms.map((term) => ({
          OR: [
            { firstName: { contains: term, mode: "insensitive" as const } },
            { lastName: { contains: term, mode: "insensitive" as const } },
          ],
        })),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        level: true,
        photoUrl: true,
        alhanEnrollments: {
          where: { sundaySchoolYearId: access.yearId, endedAt: null },
          select: { id: true },
          take: 1,
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: 20,
    })
    return NextResponse.json(
      children.map(({ alhanEnrollments, ...child }) => ({
        ...child,
        enrolledInAlhan: alhanEnrollments.length > 0,
      }))
    )
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
