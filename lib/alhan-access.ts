import { AlhanAuthority } from "@prisma/client"
import { prisma } from "./prisma"
import { newYorkCalendarDate } from "./authorization"
import { canAdministerAlhan } from "./roles"

/**
 * Who may touch what in the Alhan ministry.
 *
 * Alhan authority is assignment-based and deliberately separate from both
 * Servants Prep and Sunday School. It comes from an AlhanServantAssignment
 * naming one Alhan group (or, for a LEADER with no group, the whole program)
 * for one Sunday School year.
 *
 * Nothing here reads SundaySchoolServantAssignment, SundaySchoolClassPlacement,
 * role tags, or prep enrollment: being a Sunday School coordinator or a prep
 * servant confers no Alhan access. The single role-derived power is
 * administration (SUPER_ADMIN / PRIEST), re-read from the database.
 *
 * Routes must call getAlhanAccess on every request. Never authorize from the
 * session role.
 */

export interface AlhanAccess {
  userId: string
  /** Sunday School year the access was resolved for (null if none is open) */
  yearId: string | null
  /** Enabled SUPER_ADMIN or PRIEST (current role, from the database) */
  isAdmin: boolean
  /** Active program-wide LEADER assignment */
  isProgramLeader: boolean
  /** Groups this person leads directly */
  leaderClassIds: ReadonlySet<string>
  /** Groups this person serves in as a servant */
  servantClassIds: ReadonlySet<string>
  /** Any way into Alhan at all */
  canRead: boolean
  /** 'all' for admins and program leaders; otherwise the groups they hold */
  visibleClassIds: ReadonlySet<string> | "all"
}

const NO_ACCESS = (userId: string, yearId: string | null): AlhanAccess => ({
  userId,
  yearId,
  isAdmin: false,
  isProgramLeader: false,
  leaderClassIds: new Set(),
  servantClassIds: new Set(),
  canRead: false,
  visibleClassIds: new Set(),
})

export async function getCurrentAlhanYearId(now: Date = new Date()): Promise<string | null> {
  const today = newYorkCalendarDate(now)
  const year = await prisma.sundaySchoolYear.findFirst({
    where: { status: "OPEN", startDate: { lte: today }, endDate: { gte: today } },
    select: { id: true },
  })
  return year?.id ?? null
}

export async function getAlhanAccess(
  userId: string,
  options: { yearId?: string | null } = {}
): Promise<AlhanAccess> {
  const [user, currentYearId] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, isDisabled: true },
    }),
    options.yearId ? Promise.resolve(options.yearId) : getCurrentAlhanYearId(),
  ])
  const yearId = currentYearId ?? null

  if (!user || user.isDisabled) return NO_ACCESS(userId, yearId)

  const isAdmin = canAdministerAlhan(user.role)
  const leaderClassIds = new Set<string>()
  const servantClassIds = new Set<string>()
  let isProgramLeader = false

  if (yearId) {
    const assignments = await prisma.alhanServantAssignment.findMany({
      where: {
        userId,
        sundaySchoolYearId: yearId,
        endedAt: null,
        OR: [{ classId: null }, { class: { status: "ACTIVE" } }],
      },
      select: { authority: true, classId: true },
    })
    for (const assignment of assignments) {
      if (!assignment.classId) {
        // The database forbids a program-wide SERVANT row; ignore one anyway.
        if (assignment.authority === AlhanAuthority.LEADER) isProgramLeader = true
        continue
      }
      if (assignment.authority === AlhanAuthority.LEADER) leaderClassIds.add(assignment.classId)
      else servantClassIds.add(assignment.classId)
    }
  }

  const seesAll = isAdmin || isProgramLeader
  return {
    userId,
    yearId,
    isAdmin,
    isProgramLeader,
    leaderClassIds,
    servantClassIds,
    canRead: seesAll || leaderClassIds.size > 0 || servantClassIds.size > 0,
    visibleClassIds: seesAll ? "all" : new Set([...leaderClassIds, ...servantClassIds]),
  }
}

// ============================================
// Predicates — pure, so they unit-test without a database
// ============================================

/** Can see this group and its roster */
export function canViewAlhanClass(access: AlhanAccess, classId: string): boolean {
  if (!access.canRead) return false
  if (access.visibleClassIds === "all") return true
  return access.visibleClassIds.has(classId)
}

/** Can lead this group: edit it, enroll children, and assign its servants */
export function canLeadAlhanClass(access: AlhanAccess, classId: string): boolean {
  if (access.isAdmin || access.isProgramLeader) return true
  return access.leaderClassIds.has(classId)
}

/** Can create and archive groups */
export function canManageAlhanGroups(access: AlhanAccess): boolean {
  return access.isAdmin || access.isProgramLeader
}

/** Only administrators appoint program-wide leaders */
export function canAppointProgramLeader(access: AlhanAccess): boolean {
  return access.isAdmin
}

/**
 * May this actor create or end an assignment of `authority` in `classId`
 * (null = program-wide)? A group leader staffs their own group; the program
 * scope is administrator-only so leaders cannot appoint their own bosses.
 */
export function canAssignAlhan(
  access: AlhanAccess,
  scope: { classId: string | null; authority: AlhanAuthority }
): boolean {
  if (scope.classId === null) {
    return scope.authority === AlhanAuthority.LEADER && canAppointProgramLeader(access)
  }
  return canLeadAlhanClass(access, scope.classId)
}

/** Prisma filter for the groups this person may see. Never fails open. */
export function visibleAlhanClassWhere(access: AlhanAccess): { id?: { in: string[] } } {
  if (access.visibleClassIds === "all") return {}
  return { id: { in: Array.from(access.visibleClassIds) } }
}
