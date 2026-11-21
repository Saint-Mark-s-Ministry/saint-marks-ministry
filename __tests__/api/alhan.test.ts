import { beforeEach, describe, expect, it, vi } from 'vitest'
import { UserRole } from '@prisma/client'

// Route-level checks for the Alhan permission matrix. The real access resolver
// runs against a mocked prisma. The mock has no sundaySchoolServantAssignment,
// sundaySchoolClassPlacement, or sundaySchoolChild.create/update, so a route
// that touched Sunday School authority, moved a Sunday School placement, or
// created a duplicate child profile would throw.
const db = vi.hoisted(() => ({
  session: vi.fn(),
  user: vi.fn(),
  userFind: vi.fn(),
  year: vi.fn(),
  yearUnique: vi.fn(),
  assignmentsMany: vi.fn(),
  assignmentFirst: vi.fn(),
  assignmentCreate: vi.fn(),
  assignmentUpdate: vi.fn(),
  assignmentUnique: vi.fn(),
  classUnique: vi.fn(),
  classMany: vi.fn(),
  classCreate: vi.fn(),
  childUnique: vi.fn(),
  enrollFirst: vi.fn(),
  enrollCreate: vi.fn(),
  enrollMany: vi.fn(),
  enrollUpdateMany: vi.fn(),
  audit: vi.fn(),
}))

vi.mock('@/lib/auth-helpers', () => ({
  requireAuth: async () => {
    const user = db.session()
    if (!user) throw new Error('Unauthorized')
    return user
  },
}))
vi.mock('@/lib/audit', () => ({ recordAuditEvent: db.audit }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: db.userFind, findMany: db.user },
    sundaySchoolYear: { findFirst: db.year, findUnique: db.yearUnique },
    alhanServantAssignment: {
      findMany: db.assignmentsMany,
      findFirst: db.assignmentFirst,
      findUnique: db.assignmentUnique,
      create: db.assignmentCreate,
      update: db.assignmentUpdate,
    },
    alhanClass: { findUnique: db.classUnique, findMany: db.classMany, create: db.classCreate },
    sundaySchoolChild: { findUnique: db.childUnique },
    alhanEnrollment: { findFirst: db.enrollFirst, create: db.enrollCreate, updateMany: db.enrollUpdateMany, findMany: db.enrollMany },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({ alhanServantAssignment: { update: db.assignmentUpdate, create: db.assignmentCreate } }),
  },
}))

import { GET as listClasses, POST as createClass } from '@/app/api/alhan/classes/route'
import { GET as roster, POST as enroll } from '@/app/api/alhan/classes/[id]/children/route'
import { POST as assign, DELETE as unassign } from '@/app/api/alhan/assignments/route'
import { GET as searchChildren } from '@/app/api/alhan/children/search/route'

const YEAR = 'year-1'
const A = 'alhan-a'
const B = 'alhan-b'
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const json = (url: string, method: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

type Row = { authority: 'SERVANT' | 'LEADER'; classId: string | null }
function signIn(role: UserRole, rows: Row[] = []) {
  // The session claims admin on purpose: routes must not trust it.
  db.session.mockReturnValue({ id: 'actor', role: UserRole.SUPER_ADMIN })
  db.userFind.mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === 'actor' ? { role, isDisabled: false } : { id: where.id, role: UserRole.SERVANT, isDisabled: false }
  )
  db.assignmentsMany.mockResolvedValue(rows)
}

beforeEach(() => {
  vi.resetAllMocks()
  db.year.mockResolvedValue({ id: YEAR })
  db.yearUnique.mockResolvedValue({ id: YEAR })
  db.classUnique.mockImplementation(async ({ where }: { where: { id?: string } }) =>
    where.id === A || where.id === B
      ? { id: where.id, name: where.id, status: 'ACTIVE', sundaySchoolYearId: YEAR }
      : null
  )
  db.childUnique.mockResolvedValue({ id: 'child-1', isActive: true, status: 'ACTIVE' })
  db.enrollFirst.mockResolvedValue(null)
  db.assignmentFirst.mockResolvedValue(null)
  db.classMany.mockResolvedValue([])
  db.enrollMany.mockResolvedValue([])
  db.enrollCreate.mockResolvedValue({
    id: 'enr-1',
    startedAt: new Date(),
    child: { id: 'child-1', firstName: 'Mina', lastName: 'Saad', level: 'GRADE_2', photoUrl: null },
  })
  db.assignmentCreate.mockResolvedValue({ id: 'asg-1' })
})

describe('unauthenticated', () => {
  it('is rejected with 401', async () => {
    db.session.mockReturnValue(null)
    expect((await listClasses(json('/api/alhan/classes', 'GET'))).status).toBe(401)
  })
})

describe('unassigned servants and other ministry roles', () => {
  it.each([UserRole.SERVANT, UserRole.SERVANT_PREP, UserRole.MENTOR])(
    '%s with no Alhan assignment is denied everywhere',
    async (role) => {
      signIn(role)
      expect((await listClasses(json('/api/alhan/classes', 'GET'))).status).toBe(403)
      expect((await createClass(json('/api/alhan/classes', 'POST', { name: 'Choir' }))).status).toBe(403)
      expect((await roster(json('/x', 'GET'), ctx(A))).status).toBe(403)
      expect((await enroll(json('/x', 'POST', { childId: 'child-1' }), ctx(A))).status).toBe(403)
      expect((await searchChildren(json('/api/alhan/children/search?q=mi', 'GET'))).status).toBe(403)
      expect(
        (await assign(json('/x', 'POST', { userId: 'u2', authority: 'SERVANT', classId: A }))).status
      ).toBe(403)
      expect(db.enrollCreate).not.toHaveBeenCalled()
      expect(db.assignmentCreate).not.toHaveBeenCalled()
      expect(db.classCreate).not.toHaveBeenCalled()
    }
  )
})

describe('assigned servant', () => {
  beforeEach(() => signIn(UserRole.SERVANT, [{ authority: 'SERVANT', classId: A }]))

  it('can see their roster but not another group', async () => {
    expect((await roster(json('/x', 'GET'), ctx(A))).status).toBe(200)
    expect((await roster(json('/x', 'GET'), ctx(B))).status).toBe(403)
  })
  it('cannot enroll, create groups, search children, or assign people', async () => {
    expect((await enroll(json('/x', 'POST', { childId: 'child-1' }), ctx(A))).status).toBe(403)
    expect((await createClass(json('/x', 'POST', { name: 'Choir' }))).status).toBe(403)
    expect((await searchChildren(json('/x?q=mi', 'GET'))).status).toBe(403)
    expect((await assign(json('/x', 'POST', { userId: 'u2', authority: 'SERVANT', classId: A }))).status).toBe(403)
  })
})

describe('group leader', () => {
  beforeEach(() => signIn(UserRole.SERVANT, [{ authority: 'LEADER', classId: A }]))

  it('enrolls an existing child by reference — no profile is created or moved', async () => {
    const res = await enroll(json('/x', 'POST', { childId: 'child-1' }), ctx(A))
    expect(res.status).toBe(201)
    expect(db.enrollCreate.mock.calls[0][0].data).toMatchObject({ classId: A, childId: 'child-1', sundaySchoolYearId: YEAR })
  })
  it('cannot enroll into a group they do not lead', async () => {
    expect((await enroll(json('/x', 'POST', { childId: 'child-1' }), ctx(B))).status).toBe(403)
    expect(db.enrollCreate).not.toHaveBeenCalled()
  })
  it('rejects a child already in an Alhan group this year', async () => {
    db.enrollFirst.mockResolvedValue({ id: 'existing' })
    expect((await enroll(json('/x', 'POST', { childId: 'child-1' }), ctx(A))).status).toBe(409)
  })
  it('404s an unknown or inactive child rather than creating one', async () => {
    db.childUnique.mockResolvedValue(null)
    expect((await enroll(json('/x', 'POST', { childId: 'nope' }), ctx(A))).status).toBe(404)
    db.childUnique.mockResolvedValue({ id: 'c', isActive: false, status: 'ACTIVE' })
    expect((await enroll(json('/x', 'POST', { childId: 'c' }), ctx(A))).status).toBe(404)
  })
  it('staffs their own group but not others, and cannot create groups or program leaders', async () => {
    expect((await assign(json('/x', 'POST', { userId: 'u2', authority: 'SERVANT', classId: A }))).status).toBe(201)
    expect((await assign(json('/x', 'POST', { userId: 'u2', authority: 'SERVANT', classId: B }))).status).toBe(403)
    expect((await assign(json('/x', 'POST', { userId: 'u2', authority: 'LEADER' }))).status).toBe(403)
    expect((await createClass(json('/x', 'POST', { name: 'Choir' }))).status).toBe(403)
  })
  it('cannot assign a student or parent', async () => {
    db.userFind.mockImplementation(async ({ where }: { where: { id: string } }) =>
      where.id === 'actor'
        ? { role: UserRole.SERVANT, isDisabled: false }
        : { id: where.id, role: UserRole.PARENT, isDisabled: false }
    )
    expect((await assign(json('/x', 'POST', { userId: 'p', authority: 'SERVANT', classId: A }))).status).toBe(400)
  })
  it('can end assignments in their group only', async () => {
    db.assignmentUnique.mockResolvedValue({ id: 'a1', classId: B, authority: 'SERVANT', sundaySchoolYearId: YEAR, endedAt: null })
    expect((await unassign(json('/x?id=a1', 'DELETE'))).status).toBe(403)
    db.assignmentUnique.mockResolvedValue({ id: 'a2', classId: A, authority: 'SERVANT', sundaySchoolYearId: YEAR, endedAt: null })
    expect((await unassign(json('/x?id=a2', 'DELETE'))).status).toBe(200)
  })
})

describe('administrators', () => {
  it.each([UserRole.SUPER_ADMIN, UserRole.PRIEST])('%s can create groups and appoint program leaders', async (role) => {
    signIn(role)
    db.classUnique.mockImplementation(async ({ where }: { where: { id?: string; sundaySchoolYearId_name?: unknown } }) =>
      where.id === A ? { id: A, status: 'ACTIVE', sundaySchoolYearId: YEAR } : null
    )
    db.classCreate.mockResolvedValue({ id: 'new', name: 'Choir' })
    expect((await createClass(json('/x', 'POST', { name: 'Choir' }))).status).toBe(201)
    expect((await assign(json('/x', 'POST', { userId: 'u2', authority: 'LEADER' }))).status).toBe(201)
  })
})

describe('current role is read from the database, not the session', () => {
  it('a session that claims SUPER_ADMIN gets nothing if the account is now a plain servant', async () => {
    signIn(UserRole.SERVANT) // session says SUPER_ADMIN; database says SERVANT
    expect((await createClass(json('/x', 'POST', { name: 'Choir' }))).status).toBe(403)
  })
})
