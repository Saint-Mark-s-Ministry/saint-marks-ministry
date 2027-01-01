import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Prisma, RoleTag, UserRole } from '@prisma/client'

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), context: vi.fn(), put: vi.fn(), del: vi.fn(),
  mentorForms: vi.fn(), formEnrollments: vi.fn(), enrollment: vi.fn(), year: vi.fn(), slips: vi.fn(), existing: vi.fn(),
  create: vi.fn(), updateMany: vi.fn(), replace: vi.fn(),
}))
vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.auth }))
vi.mock('@/lib/authorization', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/authorization')>(), getAuthorizationContext: mocks.context }))
vi.mock('@vercel/blob', () => ({ put: mocks.put, del: mocks.del }))
vi.mock('@/lib/prisma', () => ({ prisma: {
  studentEnrollment: { findUnique: mocks.enrollment, findMany: mocks.formEnrollments },
  academicYear: { findFirst: mocks.year, findUnique: mocks.year },
  annualMentorInformation: { findMany: mocks.mentorForms },
  studentSlip: { findMany: mocks.slips, create: mocks.create, updateMany: mocks.updateMany, updateManyAndReturn: mocks.replace, findUnique: mocks.existing },
} }))
import { GET, POST } from '@/app/api/slips/mine/route'
import { GET as listStaffSlips } from '@/app/api/slips/route'
import { POST as review } from '@/app/api/slips/[id]/review/route'

const NOV = '2026-11-01T00:00:00.000Z'
const year = { id: 'year', name: '2026-2027', startDate: new Date('2026-09-01T00:00:00Z'), endDate: new Date('2027-06-30T00:00:00Z') }

function request({ periodStart = NOV, type = 'image/jpeg', size = 5, studentId }: { periodStart?: string; type?: string; size?: number; studentId?: string } = {}) {
  const data = new FormData()
  data.set('periodStart', periodStart)
  data.set('file', new File(['x'.repeat(size)], 'slip.jpg', { type }))
  if (studentId) data.set('studentId', studentId)
  return { formData: async () => data } as Request
}

const reviewParams = { params: Promise.resolve({ id: 'slip-1' }) }

function reviewRequest() {
  return new Request('http://localhost/api/slips/slip-1/review', {
    method: 'POST',
    body: JSON.stringify({ imageUrl: 'https://blob/current.jpg' }),
  })
}

describe('student confession slips API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-22T12:00:00Z'))
    mocks.auth.mockResolvedValue({ id: 'student-1' })
    mocks.context.mockResolvedValue({ roleTags: new Set([RoleTag.SERVANTS_PREP_STUDENT]), disabled: false, readOnly: false })
    mocks.enrollment.mockResolvedValue({ isActive: true, status: 'ACTIVE', attendanceStartDate: null, enrolledAt: new Date('2026-08-01'), academicYear: { startDate: year.startDate } })
    mocks.year.mockResolvedValue(year)
    mocks.mentorForms.mockResolvedValue([])
    mocks.formEnrollments.mockResolvedValue([])
    mocks.slips.mockResolvedValue([])
    mocks.existing.mockResolvedValue(null)
    mocks.put.mockResolvedValue({ url: 'https://blob/new.jpg' })
    mocks.del.mockResolvedValue(undefined)
    mocks.create.mockImplementation(async ({ data }) => ({ id: 'slip-1', createdAt: new Date(), ...data }))
    mocks.updateMany.mockResolvedValue({ count: 1 })
    mocks.replace.mockResolvedValue([{ id: 'slip-1', periodStart: new Date(NOV), imageUrl: 'https://blob/new.jpg', createdAt: new Date(), reviewedAt: null }])
  })
  afterEach(() => vi.useRealTimers())

  it('lists only the signed-in student’s confession slips', async () => {
    mocks.slips.mockResolvedValue([{ id: 's', periodStart: new Date(NOV), imageUrl: 'u', createdAt: new Date(), uploadedBy: 'servant' }])
    const res = await GET()
    expect(res.status).toBe(200)
    expect(mocks.slips.mock.calls[0][0].where).toEqual({ studentId: 'student-1', type: 'CONFESSION' })
    const body = await res.json()
    expect(body.studentStart).toBe('2026-09-01T00:00:00.000Z')
    expect(body.slips[0]).toMatchObject({ id: 's', uploadedByMe: false })
    expect(body.slips[0]).not.toHaveProperty('uploadedBy')
  })

  it('lists mentor form coverage for the staff tracker’s selected student and year', async () => {
    mocks.auth.mockResolvedValue({ id: 'servant-1', role: UserRole.SERVANT_PREP })
    mocks.mentorForms.mockResolvedValue([{ studentId: 'student-1' }])
    const response = await listStaffSlips(new Request(
      'http://localhost/api/slips?type=CONFESSION&studentId=student-1&academicYearId=year',
    ))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ slips: [], mentorForms: [{ studentId: 'student-1', url: null }] })
    expect(mocks.mentorForms).toHaveBeenCalledWith({
      where: { studentId: 'student-1', academicYearId: 'year' },
      select: { studentId: true },
    })
  })

  it('denies accounts without the Servants Prep student tag', async () => {
    mocks.context.mockResolvedValue({ roleTags: new Set([RoleTag.SUNDAY_SCHOOL_SERVANT]), disabled: false, readOnly: false })
    expect((await GET()).status).toBe(403)
    expect((await POST(request())).status).toBe(403)
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it('uploads for the current period under the authenticated student, ignoring a supplied studentId', async () => {
    const res = await POST(request({ studentId: 'someone-else' }))
    expect(res.status).toBe(201)
    expect(mocks.create.mock.calls[0][0].data).toMatchObject({ studentId: 'student-1', type: 'CONFESSION', periodStart: new Date(NOV), uploadedBy: 'student-1' })
    expect(mocks.put.mock.calls[0][0]).toMatch(/^slips\/confession\/student-1-\d+\.jpg$/)
  })

  it('credits an existing annual mentor submission for the first period and allows the next slip', async () => {
    mocks.enrollment.mockResolvedValue({ isActive: true, status: 'ACTIVE', enrolledAt: new Date('2025-09-01') })
    mocks.mentorForms.mockResolvedValue([{ studentId: 'student-1' }])

    const res = await GET()
    expect(await res.json()).toMatchObject({ mentorForm: { url: null }, slips: [] })
    expect(mocks.mentorForms).toHaveBeenCalledWith({
      where: { studentId: 'student-1', academicYearId: year.id },
      select: { studentId: true },
    })
    expect((await POST(request({ periodStart: '2026-09-01T00:00:00.000Z' }))).status).toBe(400)
    expect(mocks.put).not.toHaveBeenCalled()
    expect((await POST(request())).status).toBe(201)
  })

  it.each(['application', 'enrollment'] as const)('uses the signed form stored on the %s', async (source) => {
    const url = 'https://blob/approval-form.pdf'
    mocks.formEnrollments.mockResolvedValue([{
      studentId: 'student-1',
      approvalFormUrl: source === 'enrollment' ? url : null,
      student: { createdFromRegistration: source === 'application' ? [{ approvalFormUrl: url }] : [] },
    }])
    const response = await GET()
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ mentorForm: { url }, slips: [] })
    expect(mocks.formEnrollments).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ studentId: 'student-1', OR: expect.arrayContaining([{ academicYearId: year.id }]) }),
    }))
    expect((await POST(request({ periodStart: '2026-09-01T00:00:00.000Z' }))).status).toBe(400)
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it('accepts a slip for the first period when the student has no form', async () => {
    expect((await POST(request({ periodStart: '2026-09-01T00:00:00.000Z' }))).status).toBe(201)
  })

  it('allows a past period that was missed', async () => {
    mocks.enrollment.mockResolvedValue({ isActive: true, status: 'ACTIVE', attendanceStartDate: new Date('2026-08-15'), enrolledAt: new Date('2026-08-01'), academicYear: null })
    expect((await POST(request({ periodStart: '2026-09-01T00:00:00.000Z' }))).status).toBe(201)
  })

  it('rejects future periods and dates that are not a period start', async () => {
    for (const periodStart of ['2027-01-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', 'nope']) {
      expect((await POST(request({ periodStart }))).status).toBe(400)
    }
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it('rejects unsupported and oversized files', async () => {
    expect((await POST(request({ type: 'text/html' }))).status).toBe(400)
    expect((await POST(request({ size: 5 * 1024 * 1024 }))).status).toBe(400)
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it('rejects students without an active enrollment', async () => {
    mocks.enrollment.mockResolvedValue({ isActive: false, status: 'WITHDRAWN' })
    expect((await POST(request())).status).toBe(403)
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it('never replaces a slip a servant recorded', async () => {
    mocks.existing.mockResolvedValue({ id: 'slip-1', imageUrl: 'https://blob/old.jpg', uploadedBy: 'servant' })
    expect((await POST(request())).status).toBe(409)
    expect(mocks.put).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it('replaces the student’s own slip and deletes the old photo', async () => {
    mocks.existing.mockResolvedValue({ id: 'slip-1', imageUrl: 'https://blob/old.jpg', uploadedBy: 'student-1' })
    expect((await POST(request())).status).toBe(201)
    expect(mocks.replace).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'slip-1', uploadedBy: 'student-1', imageUrl: 'https://blob/old.jpg', reviewedAt: null },
    }))
    expect(mocks.del).toHaveBeenCalledWith('https://blob/old.jpg', expect.anything())
  })

  it('locks a student upload once it is verified', async () => {
    mocks.existing.mockResolvedValue({ id: 'slip-1', imageUrl: 'https://blob/old.jpg', uploadedBy: 'student-1', reviewedAt: new Date() })
    expect((await POST(request())).status).toBe(409)
    expect(mocks.put).not.toHaveBeenCalled()
  })

  it('discards the new photo if verification wins a race with replacement', async () => {
    mocks.existing.mockResolvedValue({ id: 'slip-1', imageUrl: 'https://blob/old.jpg', uploadedBy: 'student-1', reviewedAt: null })
    mocks.replace.mockResolvedValue([])
    expect((await POST(request())).status).toBe(409)
    expect(mocks.del).toHaveBeenCalledExactlyOnceWith('https://blob/new.jpg', expect.anything())
  })

  it('verifies the exact file a Prep servant reviewed', async () => {
    mocks.auth.mockResolvedValue({ id: 'servant-1' })
    mocks.context.mockResolvedValue({ roleTags: new Set([RoleTag.SERVANTS_PREP_SERVANT]), disabled: false, readOnly: false })
    expect((await review(reviewRequest(), reviewParams)).status).toBe(200)
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 'slip-1', type: 'CONFESSION', imageUrl: 'https://blob/current.jpg', reviewedAt: null },
      data: { reviewedAt: new Date(), reviewedBy: 'servant-1' },
    })
  })

  it('asks staff to review the new file if the student replaced the previous one', async () => {
    mocks.context.mockResolvedValue({ roleTags: new Set([RoleTag.SUPER_ADMIN]), disabled: false, readOnly: false })
    mocks.updateMany.mockResolvedValue({ count: 0 })
    mocks.existing.mockResolvedValue({ imageUrl: 'https://blob/replacement.jpg', reviewedAt: null })
    expect((await review(reviewRequest(), reviewParams)).status).toBe(409)
  })

  it.each([
    { roleTags: new Set([RoleTag.SERVANTS_PREP_STUDENT]), disabled: false, readOnly: false },
    { roleTags: new Set([RoleTag.PRIEST, RoleTag.SERVANTS_PREP_SERVANT]), disabled: false, readOnly: false },
    { roleTags: new Set([RoleTag.SERVANTS_PREP_SERVANT]), disabled: false, readOnly: true },
    { roleTags: new Set([RoleTag.SUPER_ADMIN]), disabled: true, readOnly: false },
  ])('blocks review by ineligible accounts (%o)', async (context) => {
    mocks.context.mockResolvedValue(context)
    expect((await review(reviewRequest(), reviewParams)).status).toBe(403)
    expect(mocks.updateMany).not.toHaveBeenCalled()
  })

  it('discards the new photo if a servant’s slip lands first', async () => {
    mocks.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }))
    expect((await POST(request())).status).toBe(409)
    expect(mocks.del).toHaveBeenCalledWith('https://blob/new.jpg', expect.anything())
  })
})
