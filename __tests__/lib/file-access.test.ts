import { RoleTag, UserRole } from '@prisma/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ context: vi.fn(), child: vi.fn(), assignment: vi.fn(), registration: vi.fn() }))
vi.mock('@/lib/authorization', async importOriginal => ({ ...await importOriginal<object>(), getAuthorizationContext: mocks.context }))
vi.mock('@/lib/sunday-school-access', () => ({ getSundaySchoolAccess: vi.fn() }))
vi.mock('@/lib/sunday-school-child-access', () => ({ loadChildForUser: mocks.child }))
vi.mock('@/lib/prisma', () => ({ prisma: {
  sundaySchoolAssignment: { findFirst: mocks.assignment }, registrationSubmission: { findFirst: mocks.registration },
} }))
import { canOpenFile } from '@/lib/file-access'

const student = { id: 'student-1', role: UserRole.STUDENT }
const mentor = { id: 'mentor-1', role: UserRole.MENTOR }
const priest = { id: 'priest-1', role: UserRole.PRIEST }
const slip = (id: string) => `slips/confession/${id}-1798900000000-abc.jpg`

describe('canOpenFile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.registration.mockResolvedValue(null)
    mocks.assignment.mockResolvedValue(null)
  })

  it('shows slips and mentor forms only to their student and admins', async () => {
    for (const path of [slip('student-1'), 'mentor-approval-forms/student-1/uuid/form.pdf']) {
      expect(await canOpenFile(student, path)).toBe(true)
      expect(await canOpenFile(priest, path)).toBe(true)
      expect(await canOpenFile(mentor, path)).toBe(false)
      expect(await canOpenFile({ ...student, id: 'student-2' }, path)).toBe(false)
    }
  })

  it('shows a child photo only to people who may see that child', async () => {
    mocks.child.mockResolvedValueOnce({ id: 'child-1' })
    expect(await canOpenFile(mentor, 'sunday-school-children/child-1-abc.jpg')).toBe(true)
    expect(mocks.child).toHaveBeenCalledWith('child-1', undefined, false)
    mocks.child.mockRejectedValueOnce(new Error('Forbidden'))
    expect(await canOpenFile(student, 'sunday-school-children/child-1-abc.jpg')).toBe(false)
  })

  it('limits rotation forms to their student, mentor scope and managers', async () => {
    mocks.context.mockResolvedValue({ roleTags: new Set([RoleTag.SERVANTS_PREP_STUDENT]) })
    expect(await canOpenFile(student, 'rotation-forms/a1/x.pdf')).toBe(false)
    expect(mocks.assignment).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'a1', studentId: 'student-1' } }))
    mocks.context.mockResolvedValue({ roleTags: new Set([RoleTag.PRIEST]) })
    expect(await canOpenFile(priest, 'rotation-forms/a1/x.pdf')).toBe(true)
  })

  it('shows sign-up forms to their applicant and keeps unknown folders closed', async () => {
    mocks.registration.mockResolvedValueOnce({ id: 'r1' })
    expect(await canOpenFile(student, 'registrations/approval-forms/x.pdf')).toBe(true)
    expect(await canOpenFile(student, 'registrations/approval-forms/y.pdf')).toBe(false)
    expect(await canOpenFile(student, 'something-new/x.pdf')).toBe(false)
  })
})
