import { RoleTag, type UserRole } from '@prisma/client'
import { getAuthorizationContext, scopeIdWhere } from '@/lib/authorization'
import { FILES_ROUTE } from '@/lib/file-storage'
import { prisma } from '@/lib/prisma'
import { isAdmin } from '@/lib/roles'
import { getSundaySchoolAccess } from '@/lib/sunday-school-access'
import { loadChildForUser } from '@/lib/sunday-school-child-access'

/**
 * Who may open a stored file, decided from where it was stored. Mirrors the API
 * that hands out each link: a link alone is never enough. Unknown places are
 * closed to everyone but admins.
 */
export async function canOpenFile(user: { id: string; role: UserRole }, pathname: string): Promise<boolean> {
  const [folder, second, third] = pathname.split('/')

  // Names and faces appear throughout the app for every signed-in role.
  if (folder === 'profile-pictures' || (folder === 'registrations' && second === 'profile-images')) return true

  if (folder === 'sunday-school-children' && second) {
    // {childId}-{random}.{ext}
    const childId = second.slice(0, second.lastIndexOf('-'))
    return loadChildForUser(childId, await getSundaySchoolAccess(user), false).then(() => true, (error: unknown) => {
      if (error instanceof Error && ['Forbidden', 'Not found'].includes(error.message)) return false
      throw error
    })
  }

  if (folder === 'rotation-forms' && second) {
    const context = await getAuthorizationContext(user.id)
    if (context.disabled) return false
    if ([RoleTag.SUPER_ADMIN, RoleTag.SERVANTS_PREP_SERVANT, RoleTag.PRIEST].some(tag => context.roleTags.has(tag))) return true
    return Boolean(await prisma.sundaySchoolAssignment.findFirst({
      where: {
        id: second,
        ...(context.roleTags.has(RoleTag.SERVANTS_PREP_STUDENT) ? { studentId: user.id } : { student: scopeIdWhere(context.prepStudentScope) }),
      },
      select: { id: true },
    }))
  }

  if (isAdmin(user.role)) return true
  // slips/{type}/{studentId}-{time}-{random}.{ext}
  if (folder === 'slips' && third) return third.split('-').slice(0, -2).join('-') === user.id
  if (folder === 'mentor-approval-forms') return second === user.id
  // Approval forms attached at sign-up, before the applicant had an account.
  if (folder === 'registrations') {
    return Boolean(await prisma.registrationSubmission.findFirst({
      where: { createdUserId: user.id, approvalFormUrl: FILES_ROUTE + pathname }, select: { id: true },
    }))
  }
  return false
}
