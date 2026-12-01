import { NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth-helpers"
import { getAlhanAccess, getCurrentAlhanYearId, type AlhanAccess } from "@/lib/alhan-access"
import { prisma } from "@/lib/prisma"

export const forbidden = () => NextResponse.json({ error: "Forbidden" }, { status: 403 })
export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 })
export const notFound = (what: string) => NextResponse.json({ error: `${what} not found` }, { status: 404 })

/**
 * Resolve the signed-in user's Alhan access from the database for the current
 * (or an explicitly requested) Sunday School year. Authority is never taken
 * from the session role.
 */
export async function loadAlhanAccess(requestedYearId?: string | null) {
  const user = await requireAuth()
  let yearId: string | null | undefined = requestedYearId
  if (yearId) {
    const exists = await prisma.sundaySchoolYear.findUnique({ where: { id: yearId }, select: { id: true } })
    if (!exists) yearId = null
  } else {
    yearId = await getCurrentAlhanYearId()
  }
  const access: AlhanAccess = await getAlhanAccess(user.id, { yearId })
  return { user, access }
}

export const alhanClassSelect = {
  id: true,
  name: true,
  description: true,
  status: true,
  sundaySchoolYearId: true,
  createdAt: true,
  updatedAt: true,
} as const

/** Name-only person fields; deliberately excludes email and phone. */
export const alhanPersonSelect = { id: true, name: true, profileImageUrl: true } as const
