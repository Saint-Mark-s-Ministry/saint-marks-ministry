import { RoleTag } from '@prisma/client'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { AuthorizationError, getAuthorizationContext } from '@/lib/authorization'

export async function getRetreatViewer() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return { error: 'Unauthorized', status: 401 } as const
  const { user } = session
  if (user.mustChangePassword) return { error: 'Password change required', status: 403 } as const

  try {
    const access = await getAuthorizationContext(user.id)
    if (access.disabled) return { error: 'Unauthorized', status: 401 } as const
    const canManageRoster = access.prepStudentScope.kind === 'all'
    const canRegister = !canManageRoster && access.roleTags.has(RoleTag.SERVANTS_PREP_STUDENT)
    if (!canManageRoster && !canRegister) {
      return { error: 'Forbidden', status: 403 } as const
    }
    return { user, canManageRoster, canRegister, readOnly: Boolean(session.impersonating) } as const
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: 'Unauthorized', status: 401 } as const
    throw error
  }
}
