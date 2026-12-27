// Give each future retreat its own key so registrations stay with their event.
export const SERVANTS_PREP_RETREAT_KEY = 'servants-prep-retreat'

export const RETREAT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const
export const RETREAT_ATTENDEE_ROLES = ['Servant', 'Student'] as const
export const RETREAT_SLIP_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const
export const RETREAT_SLIP_MAX_BYTES = 4 * 1024 * 1024
export const RETREAT_REGISTRATION_API = '/api/retreat-registration'

export function retreatSlipPath(userId: string) {
  const query = new URLSearchParams({ userId })
  return `${RETREAT_REGISTRATION_API}/permission-slip?${query}`
}

export function defaultRetreatAttendeeRole(role: string) {
  return role === 'STUDENT' ? 'Student' : 'Servant'
}
