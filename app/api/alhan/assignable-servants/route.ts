import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { handleApiError } from "@/lib/api-utils"
import { canBeAssignedToAlhan } from "@/lib/roles"
import { forbidden, loadAlhanAccess, alhanPersonSelect } from "@/lib/alhan-api"

// GET /api/alhan/assignable-servants?q=... — people a leader may staff Alhan with.
// Names only; no email or phone.
export async function GET(request: Request) {
  try {
    const { access } = await loadAlhanAccess()
    const canStaff = access.isAdmin || access.isProgramLeader || access.leaderClassIds.size > 0
    if (!canStaff) return forbidden()

    const q = (new URL(request.url).searchParams.get("q") ?? "").trim()
    const users = await prisma.user.findMany({
      where: {
        isDisabled: false,
        role: { in: ["SUPER_ADMIN", "PRIEST", "SERVANT_PREP", "MENTOR", "SERVANT"] },
        ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      },
      select: { ...alhanPersonSelect, role: true },
      orderBy: { name: "asc" },
      take: 50,
    })
    return NextResponse.json(users.filter((u) => canBeAssignedToAlhan(u.role)).map(({ role: _role, ...u }) => u))
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
