import { RoleTag, UserRole } from '@prisma/client'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { AuthorizationError, getAuthorizationContext } from '@/lib/authorization'
import { prisma } from '@/lib/prisma'

export async function getRetreatViewer() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return { error: 'Unauthorized', status: 401 } as const
  const { user } = session
  if (user.mustChangePassword) return { error: 'Password change required', status: 403 } as const

  try {
    const [access, profile] = await Promise.all([
      getAuthorizationContext(user.id),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { name: true, email: true, phone: true, role: true, authVersion: true, mustChangePassword: true },
      }),
    ])
    if (access.disabled || !profile || profile.authVersion !== user.authVersion) {
      return { error: 'Forbidden', status: 403 } as const
    }
    if (profile.mustChangePassword && !session.impersonating) return { error: 'Password change required', status: 403 } as const
    const canManageRoster = access.prepStudentScope.kind === 'all'
    const isStudent = profile.role === UserRole.STUDENT || access.roleTags.has(RoleTag.SERVANTS_PREP_STUDENT)
    const isViewingAs = Boolean(session.impersonating)
    const readOnly = isViewingAs || profile.role === UserRole.PRIEST || access.roleTags.has(RoleTag.PRIEST)
    return { user: { id: user.id, ...profile }, canManageRoster, isStudent, isViewingAs, readOnly }
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: 'Forbidden', status: 403 } as const
    throw error
  }
}
