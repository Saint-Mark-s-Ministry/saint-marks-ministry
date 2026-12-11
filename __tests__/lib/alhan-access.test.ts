import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AlhanAuthority, UserRole } from '@prisma/client'

// The mocked prisma deliberately has NO sundaySchoolServantAssignment,
// userRoleAssignment, studentEnrollment, or sundaySchoolClassPlacement. If the
// Alhan resolver ever consulted prep or Sunday School authority it would throw
// here, so "existing authority does not confer Alhan access" is enforced
// structurally, not just by the examples below.
const db = vi.hoisted(() => ({
  user: vi.fn(),
  year: vi.fn(),
  assignments: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: db.user },
    sundaySchoolYear: { findFirst: db.year },
    alhanServantAssignment: { findMany: db.assignments },
  },
}))

import {
  canAppointProgramLeader,
  canAssignAlhan,
  canLeadAlhanClass,
  canManageAlhanGroups,
  canViewAlhanClass,
  getAlhanAccess,
  visibleAlhanClassWhere,
} from '@/lib/alhan-access'
import { canAdministerAlhan, canBeAssignedToAlhan } from '@/lib/roles'

const YEAR = 'year-1'
const CLASS_A = 'alhan-a'
const CLASS_B = 'alhan-b'

function as(role: UserRole, rows: Array<{ authority: AlhanAuthority; classId: string | null }> = [], isDisabled = false) {
  db.user.mockResolvedValue({ role, isDisabled })
  db.year.mockResolvedValue({ id: YEAR })
  db.assignments.mockResolvedValue(rows)
}

describe('getAlhanAccess', () => {
  beforeEach(() => vi.resetAllMocks())

  it('unassigned servant has no access and sees nothing', async () => {
    as(UserRole.SERVANT)
    const access = await getAlhanAccess('u1')
    expect(access.canRead).toBe(false)
    expect(canViewAlhanClass(access, CLASS_A)).toBe(false)
    expect(canLeadAlhanClass(access, CLASS_A)).toBe(false)
    expect(visibleAlhanClassWhere(access)).toEqual({ id: { in: [] } })
  })

  it('assigned servant sees only their group and cannot lead it', async () => {
    as(UserRole.SERVANT, [{ authority: 'SERVANT', classId: CLASS_A }])
    const access = await getAlhanAccess('u1')
    expect(access.canRead).toBe(true)
    expect(canViewAlhanClass(access, CLASS_A)).toBe(true)
    expect(canViewAlhanClass(access, CLASS_B)).toBe(false)
    expect(canLeadAlhanClass(access, CLASS_A)).toBe(false)
    expect(canManageAlhanGroups(access)).toBe(false)
    expect(canAssignAlhan(access, { classId: CLASS_A, authority: 'SERVANT' })).toBe(false)
  })

  it('group leader leads only their own group', async () => {
    as(UserRole.SERVANT, [{ authority: 'LEADER', classId: CLASS_A }])
    const access = await getAlhanAccess('u1')
    expect(canLeadAlhanClass(access, CLASS_A)).toBe(true)
    expect(canLeadAlhanClass(access, CLASS_B)).toBe(false)
    expect(canAssignAlhan(access, { classId: CLASS_A, authority: 'LEADER' })).toBe(true)
    expect(canAssignAlhan(access, { classId: CLASS_B, authority: 'SERVANT' })).toBe(false)
    expect(canManageAlhanGroups(access)).toBe(false)
    // Leaders cannot appoint program-wide leaders.
    expect(canAssignAlhan(access, { classId: null, authority: 'LEADER' })).toBe(false)
  })

  it('program leader manages every group but cannot appoint program leaders', async () => {
    as(UserRole.SERVANT, [{ authority: 'LEADER', classId: null }])
    const access = await getAlhanAccess('u1')
    expect(access.isProgramLeader).toBe(true)
    expect(canManageAlhanGroups(access)).toBe(true)
    expect(canLeadAlhanClass(access, CLASS_B)).toBe(true)
    expect(canAppointProgramLeader(access)).toBe(false)
    expect(visibleAlhanClassWhere(access)).toEqual({})
  })

  it('ignores a program-wide SERVANT row', async () => {
    as(UserRole.SERVANT, [{ authority: 'SERVANT', classId: null }])
    expect((await getAlhanAccess('u1')).canRead).toBe(false)
  })

  it.each([UserRole.SERVANT_PREP, UserRole.MENTOR, UserRole.STUDENT, UserRole.PARENT])(
    '%s with no Alhan assignment has no access, whatever else they hold',
    async (role) => {
      as(role)
      const access = await getAlhanAccess('u1')
      expect(access.canRead).toBe(false)
      expect(access.isAdmin).toBe(false)
    }
  )

  it('administrators (SUPER_ADMIN, PRIEST) administer without an assignment', async () => {
    for (const role of [UserRole.SUPER_ADMIN, UserRole.PRIEST]) {
      as(role)
      const access = await getAlhanAccess('u1')
      expect(access.isAdmin).toBe(true)
      expect(canManageAlhanGroups(access)).toBe(true)
      expect(canAppointProgramLeader(access)).toBe(true)
    }
  })

  it('disabled accounts get nothing, even with assignments or admin role', async () => {
    as(UserRole.SUPER_ADMIN, [{ authority: 'LEADER', classId: CLASS_A }], true)
    const access = await getAlhanAccess('u1')
    expect(access.canRead).toBe(false)
    expect(access.isAdmin).toBe(false)
    expect(db.assignments).not.toHaveBeenCalled()
  })

  it('missing user and no open year are both empty, not errors', async () => {
    db.user.mockResolvedValue(null)
    db.year.mockResolvedValue(null)
    expect((await getAlhanAccess('ghost')).canRead).toBe(false)

    as(UserRole.SERVANT)
    db.year.mockResolvedValue(null)
    const noYear = await getAlhanAccess('u1')
    expect(noYear.canRead).toBe(false)
    expect(db.assignments).not.toHaveBeenCalled()
  })

  it('only queries active assignments for the resolved year', async () => {
    as(UserRole.SERVANT)
    await getAlhanAccess('u1')
    expect(db.assignments.mock.calls[0][0].where).toMatchObject({
      userId: 'u1',
      sundaySchoolYearId: YEAR,
      endedAt: null,
    })
  })
})

describe('Alhan role helpers', () => {
  it('only SUPER_ADMIN and PRIEST administer Alhan', () => {
    for (const role of Object.values(UserRole)) {
      expect(canAdministerAlhan(role)).toBe(role === 'SUPER_ADMIN' || role === 'PRIEST')
    }
  })
  it('students and parents cannot be assigned', () => {
    expect(canBeAssignedToAlhan(UserRole.STUDENT)).toBe(false)
    expect(canBeAssignedToAlhan(UserRole.PARENT)).toBe(false)
    expect(canBeAssignedToAlhan(UserRole.SERVANT)).toBe(true)
  })
})
