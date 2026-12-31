export const RETREAT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const
export const RETREAT_ATTENDEE_ROLES = ['Servant', 'Student'] as const
export const RETREAT_SLIP_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const
export const RETREAT_FLYER_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const RETREAT_SLIP_MAX_BYTES = 4 * 1024 * 1024
export const RETREAT_FLYER_MAX_BYTES = 4 * 1024 * 1024
export const RETREAT_REGISTRATION_API = '/api/retreat-registration'

export function retreatSlipPath(retreatKey: string, userId: string) {
  const query = new URLSearchParams({ retreatKey, userId })
  return `${RETREAT_REGISTRATION_API}/permission-slip?${query}`
}

export function retreatFlyerPath(retreatKey: string, updatedAt: Date) {
  const query = new URLSearchParams({ retreatKey, version: updatedAt.getTime().toString() })
  return `${RETREAT_REGISTRATION_API}/flyer?${query}`
}

export function defaultRetreatAttendeeRole(role: string) {
  return role === 'STUDENT' ? 'Student' : 'Servant'
}
