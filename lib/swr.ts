import type { SundaySchoolCheckIns } from '@/types/sunday-school-check-ins'
import { SUNDAY_SCHOOL_ATTENDANCE_REMINDERS_URL } from '@/types/sunday-school-attendance-reminders'
import type { ContactBookResponse } from '@/lib/contact-book'
import { RETREAT_REGISTRATION_API } from '@/lib/retreat-registration'
import type { MenteeAttendanceHistory } from '@/types/mentee-attendance'
import type { StudentHistory, StudentHistoryTarget } from '@/lib/student-history'
import type { PushNotificationCategory } from '@/lib/push-notification-categories'
import { LITURGICAL_API_VERSION, type DailyReadings, type LiturgicalCalendarDay, type LiturgicalCalendarResponse, type LiturgicalDay, type LiturgicalLanguage } from '@/lib/liturgical'
import useSWR, { SWRConfiguration, mutate } from 'swr'
import useSWRMutation from 'swr/mutation'

// Default fetcher for SWR
export const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) {
    const error = new Error('An error occurred while fetching the data.')
    const data = await res.json().catch(() => ({}))
    ;(error as Error & { info: unknown; status: number }).info = data
    ;(error as Error & { info: unknown; status: number }).status = res.status
    throw error
  }
  return res.json()
}

// Default SWR options for the app
export const defaultSWRConfig: SWRConfiguration = {
  fetcher,
  revalidateOnFocus: false, // Don't refetch when window regains focus
  revalidateOnReconnect: true, // Refetch when network reconnects
  dedupingInterval: 5000, // Dedupe requests within 5 seconds
  errorRetryCount: 3, // Retry failed requests 3 times
}

export const pushPreferencesUrl = '/api/notifications/preferences'

export function usePushPreferences(userId: string) {
  return useSWR<{ mutedCategories: PushNotificationCategory[] }>(
    [pushPreferencesUrl, userId],
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, revalidateOnFocus: true },
  )
}

export function useStudentHistory(target: StudentHistoryTarget, viewerId?: string) {
  const url = `/api/sunday-school/children/${encodeURIComponent(target.id)}/history`
  return useSWR<StudentHistory>(viewerId ? [url, viewerId] : null, ([endpoint]: [string, string]) => fetcher(endpoint), {
    ...defaultSWRConfig,
    revalidateOnFocus: true,
    // A reopened panel must check the current permissions before showing cached history.
    revalidateOnMount: true,
    dedupingInterval: 0,
    shouldRetryOnError: false,
  })
}

export interface StudentHistoryPrivateNotes {
  notes: Array<{ id: string; content: string; createdAt: string; author: { id: string; name: string } }>
}

export function useStudentHistoryPrivateNotes(childId: string | null, viewerId?: string) {
  return useSWR<StudentHistoryPrivateNotes>(
    childId && viewerId ? [`/api/sunday-school/priest-notes?childId=${encodeURIComponent(childId)}`, viewerId] : null,
    ([endpoint]: [string, string]) => fetcher(endpoint),
    { ...defaultSWRConfig, revalidateOnFocus: true, revalidateOnMount: true, shouldRetryOnError: false },
  )
}

// Aggressive caching for static/rarely-changing data
export const staticDataConfig: SWRConfiguration = {
  fetcher,
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  revalidateIfStale: false,
  dedupingInterval: 60000, // 1 minute deduplication
  errorRetryCount: 3,
}

// Custom hooks for common data fetching patterns
export function useEnrollments(mentorId?: string, options?: SWRConfiguration) {
  const url = mentorId
    ? `/api/enrollments?mentorId=${mentorId}`
    : '/api/enrollments'
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

export function useMenteeAttendanceHistory(studentId: string, viewerId?: string) {
  return useSWR<MenteeAttendanceHistory>(
    viewerId ? [`/api/students/${encodeURIComponent(studentId)}/attendance`, viewerId] : null,
    ([url]: [string, string]) => fetcher(url),
    {
      ...defaultSWRConfig,
      revalidateOnFocus: true,
      revalidateOnMount: true,
      dedupingInterval: 0,
      shouldRetryOnError: false,
    },
  )
}

export function useDashboardStats(options?: SWRConfiguration) {
  return useSWR('/api/dashboard/stats', fetcher, {
    ...defaultSWRConfig,
    refreshInterval: 30000, // Refresh every 30 seconds
    ...options
  })
}

// Registration system hooks
export function useInviteCodes(statusFilter?: string, options?: SWRConfiguration) {
  const url = statusFilter
    ? `/api/registration/invite-codes?status=${statusFilter}`
    : '/api/registration/invite-codes'
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

export function useRegistrationSubmissions(
  filters?: { status?: string; page?: number; limit?: number },
  options?: SWRConfiguration
) {
  const params = new URLSearchParams()
  if (filters?.status) params.set('status', filters.status)
  if (filters?.page) params.set('page', String(filters.page))
  if (filters?.limit) params.set('limit', String(filters.limit))
  const query = params.toString()
  const url = `/api/registration/submissions${query ? `?${query}` : ''}`
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

export function useRegistrationSettings(options?: SWRConfiguration) {
  return useSWR('/api/registration/settings', fetcher, {
    ...staticDataConfig,
    ...options,
  })
}

export interface StudentApplicationState {
  annualMentorRequired: boolean
  academicYear: { id: string; name: string } | null
  missingDetails: string[]
  complete: boolean
}

export function useStudentApplicationState(enabled = true, options?: SWRConfiguration) {
  return useSWR<StudentApplicationState>(
    enabled ? '/api/registration/application' : null,
    fetcher,
    {
      ...defaultSWRConfig,
      shouldRetryOnError: false,
      ...options,
    }
  )
}

// Servant application hooks
export function useServantApplications(statusFilter?: string, options?: SWRConfiguration) {
  const url = statusFilter
    ? `/api/servant-applications?status=${statusFilter}`
    : '/api/servant-applications'
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

// Parent portal hooks
export function useParentChildren(options?: SWRConfiguration) {
  return useSWR('/api/parent/children', fetcher, { ...defaultSWRConfig, ...options })
}

export function useChildRegistrationRequests(statusFilter?: string, options?: SWRConfiguration) {
  const url = statusFilter
    ? `/api/sunday-school/child-registrations?status=${statusFilter}`
    : '/api/sunday-school/child-registrations'
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

export function useClassAverages(options?: SWRConfiguration) {
  return useSWR('/api/dashboard/class-averages', fetcher, { ...defaultSWRConfig, ...options })
}

// Sunday School mode hooks (the Sunday School class itself)
export function useSundaySchoolDashboard(
  academicYearId?: string,
  classId?: string,
  audience: 'children' | 'servants' = 'children',
  options?: SWRConfiguration
) {
  const params = new URLSearchParams()
  if (academicYearId) params.set('academicYearId', academicYearId)
  if (classId) params.set('classId', classId)
  if (audience !== 'children') params.set('audience', audience)
  const query = params.toString()
  const url = `/api/sunday-school/dashboard${query ? `?${query}` : ''}`
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

export function useSundaySchoolServantAttendance(
  classId?: string,
  date?: string,
  options?: SWRConfiguration
) {
  const params = new URLSearchParams()
  if (classId) params.set('classId', classId)
  if (date) params.set('date', date)
  return useSWR(
    classId && date ? `/api/sunday-school/servant-attendance?${params.toString()}` : null,
    fetcher,
    { ...defaultSWRConfig, ...options }
  )
}

export function useSundaySchoolAgeGroups(options?: SWRConfiguration) {
  return useSWR('/api/sunday-school/age-groups', fetcher, { ...defaultSWRConfig, ...options })
}

export function useSundaySchoolClasses(options?: SWRConfiguration) {
  return useSWR('/api/sunday-school/classes', fetcher, { ...defaultSWRConfig, ...options })
}

export function useSundaySchoolFamilies(options?: SWRConfiguration) {
  return useSWR('/api/sunday-school/families', fetcher, { ...defaultSWRConfig, ...options })
}

export function useSundaySchoolClass(classId?: string, options?: SWRConfiguration) {
  return useSWR(
    classId ? `/api/sunday-school/classes/${classId}` : null,
    fetcher,
    { ...defaultSWRConfig, ...options }
  )
}

export function useSundaySchoolLessons(
  filters?: { from?: string; to?: string; classId?: string; scope?: 'year' },
  options?: SWRConfiguration
) {
  const params = new URLSearchParams()
  if (filters?.from) params.set('from', filters.from)
  if (filters?.to) params.set('to', filters.to)
  if (filters?.classId) params.set('classId', filters.classId)
  if (filters?.scope) params.set('scope', filters.scope)
  const query = params.toString()
  return useSWR(`/api/sunday-school/lessons${query ? `?${query}` : ''}`, fetcher, {
    ...defaultSWRConfig,
    ...options,
  })
}

export function useSundaySchoolHomework(
  classId?: string,
  includeArchived = false,
  options?: SWRConfiguration
) {
  const params = new URLSearchParams()
  if (classId) params.set('classId', classId)
  if (includeArchived) params.set('includeArchived', 'true')
  const query = params.toString()
  return useSWR(`/api/sunday-school/homework${query ? `?${query}` : ''}`, fetcher, {
    ...defaultSWRConfig,
    ...options,
  })
}

export function useSundaySchoolMemorizations(
  classId?: string,
  includeArchived = false,
  options?: SWRConfiguration
) {
  const params = new URLSearchParams()
  if (classId) params.set('classId', classId)
  if (includeArchived) params.set('includeArchived', 'true')
  const query = params.toString()
  return useSWR(`/api/sunday-school/memorizations${query ? `?${query}` : ''}`, fetcher, {
    ...defaultSWRConfig,
    ...options,
  })
}

export function useSundaySchoolChildren(classId?: string, options?: SWRConfiguration) {
  const url = classId
    ? `/api/sunday-school/children?classId=${classId}`
    : '/api/sunday-school/children'
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}

export function useSundaySchoolBirthdays(options?: SWRConfiguration) {
  return useSWR('/api/sunday-school/birthdays', fetcher, { ...defaultSWRConfig, ...options })
}

/** Only the children who need a call or visit, with their latest contact (Home and Care). */
export function useSundaySchoolFollowUps(options?: SWRConfiguration) {
  return useSWR('/api/sunday-school/visitations?view=follow-up', fetcher, { ...defaultSWRConfig, ...options })
}

export function useSundaySchoolCheckIns(classId?: string) {
  const url = classId
    ? `/api/sunday-school/follow-up-assignments?classId=${encodeURIComponent(classId)}`
    : '/api/sunday-school/follow-up-assignments'
  return useSWR<SundaySchoolCheckIns>(url, fetcher, {
    ...defaultSWRConfig, revalidateOnFocus: true, refreshInterval: 60000,
  })
}

export function useSundaySchoolVisitations(options?: SWRConfiguration) {
  return useSWR('/api/sunday-school/visitations', fetcher, {
    ...defaultSWRConfig,
    ...options,
  })
}

export function useSundaySchoolFeedback(
  status = 'ACTIVE',
  sort = 'TOP',
  options?: SWRConfiguration
) {
  const params = new URLSearchParams({ status, sort })
  return useSWR(`/api/sunday-school/feedback?${params.toString()}`, fetcher, {
    ...defaultSWRConfig,
    ...options,
  })
}

export function useSundaySchoolSessionAttendance(sessionId?: string, options?: SWRConfiguration) {
  return useSWR(
    sessionId ? `/api/sunday-school/sessions/${sessionId}/attendance` : null,
    fetcher,
    { ...defaultSWRConfig, ...options }
  )
}

export function useMenteeAnalytics(studentIds?: string[], options?: SWRConfiguration) {
  const url = studentIds && studentIds.length > 0
    ? `/api/students/analytics/batch?studentIds=${studentIds.join(',')}`
    : null
  return useSWR(url, fetcher, { ...defaultSWRConfig, ...options })
}


export function useSundaySchoolOrganization() {
  return useSWR<import('@/lib/sunday-school-organization').SundaySchoolOrganization>(
    '/api/sunday-school/organization', fetcher, defaultSWRConfig,
  )
}


export function usePriestOverseers(enabled: boolean) {
  return useSWR<Array<import('@/lib/sunday-school-organization').OrganizationPerson & { isDisabled: boolean }>>(
    enabled ? '/api/users?role=PRIEST' : null, fetcher, defaultSWRConfig,
  )
}

export interface AcademicYearSummary {
  id: string
  name: string
  startDate: string
  endDate: string
  isActive: boolean
  _count?: { lessons: number; exams: number }
}

export function useAcademicYears(enabled = true, options?: SWRConfiguration) {
  return useSWR<AcademicYearSummary[]>(enabled ? '/api/academic-years' : null, fetcher, {
    ...staticDataConfig,
    ...options,
  })
}

export interface LessonSummary {
  id: string
  title: string
  subtitle?: string | null
  speaker?: string | null
  scheduledDate: string
  status: 'SCHEDULED' | 'CANCELLED' | 'NO_CLASS' | 'COMPLETED'
  lessonNumber: number
  isExamDay: boolean
  examSection?: { id: string; displayName: string } | null
}

export function useLessons(academicYearId?: string | null, options?: SWRConfiguration) {
  return useSWR<LessonSummary[]>(
    // By scheduled date, like curriculum and roll call: a lesson can keep an older year assignment.
    academicYearId ? `/api/lessons?scheduledInAcademicYearId=${academicYearId}` : null,
    fetcher,
    { ...defaultSWRConfig, ...options }
  )
}

export interface ExamSummary {
  id: string
  examDate: string
  yearLevel: string
  totalPoints: number
  examSection: { id: string; displayName: string }
}

export function useExams(academicYearId?: string | null, options?: SWRConfiguration) {
  return useSWR<ExamSummary[]>(
    academicYearId ? `/api/exams?academicYearId=${academicYearId}` : null,
    fetcher,
    { ...defaultSWRConfig, ...options }
  )
}

export function useMakeupExams(enabled = true) {
  return useSWR(enabled ? '/api/makeup-exams' : null, fetcher, defaultSWRConfig)
}

export function useMakeupExamScores(examId: string) {
  return useSWR(`/api/exams/${examId}/makeup-scores`, fetcher, defaultSWRConfig)
}

export function refreshMakeupExamScores(examId: string) {
  return mutate(`/api/exams/${examId}/makeup-scores`)
}

export function useRetreatAvailability(userId?: string) {
  return useSWR<{ available: boolean }>(
    userId ? [RETREAT_REGISTRATION_API, userId] : null,
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, revalidateOnFocus: true, refreshInterval: 60_000 },
  )
}

export function useDigitalExams(enabled = true) {
  return useSWR<import('@/lib/digital-exam-types').DigitalExamList>(enabled ? '/api/digital-exams' : null, fetcher, { ...defaultSWRConfig, refreshInterval: 2000 })
}
export function useDigitalExam(examId: string, enabled = true) {
  return useSWR<import('@/lib/digital-exam-types').DigitalExamView>(enabled ? `/api/digital-exams/${examId}` : null, fetcher, { ...defaultSWRConfig, dedupingInterval: 500, refreshInterval: 2000, refreshWhenHidden: false })
}

export function useSundaySchoolMeetings(ageGroupId: string, meetingId?: string) {
  const params = new URLSearchParams({ ageGroupId })
  if (meetingId) params.set('meetingId', meetingId)
  return useSWR(`/api/sunday-school/servants-meetings?${params}`, fetcher, {
    ...defaultSWRConfig,
    revalidateOnFocus: true,
    refreshInterval: 60000,
  })
}

/** Cache the directory by effective identity so View as cannot reuse another user's contacts. */
export function useContactBook(userId: string | undefined) {
  return useSWR<ContactBookResponse, Error & { status?: number }>(
    userId ? ['contact-book', userId, '/api/contact-book'] : null,
    ([, , url]: [string, string, string]) => fetcher(url),
    {
      ...defaultSWRConfig,
      revalidateOnMount: true,
      revalidateOnFocus: true,
      refreshInterval: 60000,
      keepPreviousData: false,
      shouldRetryOnError: error => error.status !== 401 && error.status !== 403,
    }
  )
}

// Church calendar (Coptic IO, via /api/liturgical). Dated answers rarely change,
// so these cache for the session; "today" is resolved on the server. The `v`
// parameter moves past answers browsers cached under an older meaning.
const liturgicalConfig: SWRConfiguration = { ...staticDataConfig, errorRetryCount: 1 }

export function useLiturgicalDay(date?: string | null, lang: LiturgicalLanguage = 'en', options?: SWRConfiguration) {
  const params = new URLSearchParams({ lang, v: LITURGICAL_API_VERSION })
  if (date) params.set('date', date)
  return useSWR<LiturgicalDay>(`/api/liturgical/day?${params}`, fetcher, { ...liturgicalConfig, ...options })
}

export function useDailyReadings(date: string | null, lang: LiturgicalLanguage = 'en', options?: SWRConfiguration) {
  const params = new URLSearchParams({ lang, v: LITURGICAL_API_VERSION })
  if (date) params.set('date', date)
  return useSWR<DailyReadings, Error & { status?: number }>(`/api/liturgical/readings?${params}`, fetcher, {
    ...liturgicalConfig,
    keepPreviousData: true,
    ...options,
  })
}

const LITURGICAL_CALENDAR_CHUNK = 60

/** Feasts and fasts for each date (e.g. every lesson Sunday). Never blocks a page: failures leave it empty. */
export function useLiturgicalCalendar(dates: string[], options?: SWRConfiguration) {
  const unique = Array.from(new Set(dates.filter(Boolean))).sort()
  const chunks: string[] = []
  for (let i = 0; i < unique.length; i += LITURGICAL_CALENDAR_CHUNK) {
    chunks.push(unique.slice(i, i + LITURGICAL_CALENDAR_CHUNK).join(','))
  }
  return useSWR<Record<string, LiturgicalCalendarDay>>(
    chunks.length > 0 ? ['liturgical-calendar', ...chunks] : null,
    async ([, ...keys]: string[]) => {
      const responses = await Promise.all(
        keys.map((key) => fetcher(`/api/liturgical/calendar?dates=${key}&v=${LITURGICAL_API_VERSION}`) as Promise<LiturgicalCalendarResponse>)
      )
      return Object.assign({}, ...responses.map((response) => response.days))
    },
    { ...liturgicalConfig, shouldRetryOnError: false, ...options }
  )
}

export function useSundaySchoolRotationForms() {
  return useSWR<import('@/types/rotation-forms').RotationFormReview[]>('/api/sunday-school/rotation-forms', fetcher, { ...defaultSWRConfig, revalidateOnFocus: true, refreshInterval: 15000 })
}

export function usePrepRotationAssignments() {
  return useSWR<import('@/types/rotation-forms').PrepRotationAssignment[]>('/api/sunday-school/assignments', fetcher, { ...defaultSWRConfig, revalidateOnFocus: true, refreshInterval: 15000 })
}
export function useSundaySchoolIndividualAttendance(classId?: string, options?: SWRConfiguration) {
  return useSWR(classId ? `/api/sunday-school/attendance/history?classId=${encodeURIComponent(classId)}` : null, fetcher, {
    ...defaultSWRConfig,
    ...options,
  })
}

export function usePasskeyAvailability() {
  return useSWR<{ enabled: boolean }>('/api/public/passkeys', fetcher, {
    ...defaultSWRConfig, revalidateOnFocus: true, revalidateIfStale: true, shouldRetryOnError: false,
  })
}

export function usePasskeys(enabled: boolean) {
  return useSWR<{ passkeys: { id: string; name: string; createdAt: string; lastUsedAt: string | null }[] }>(
    enabled ? '/api/passkeys' : null, fetcher, defaultSWRConfig,
  )
}

/** User-specific cache prevents a prior account's reminders from appearing after switching. */
export function useSundaySchoolAttendanceReminders(userId?: string) {
  return useSWR<{ reminders: import('@/types/sunday-school-attendance-reminders').SundaySchoolAttendanceReminder[] }>(
    userId ? [SUNDAY_SCHOOL_ATTENDANCE_REMINDERS_URL, userId] : null,
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, revalidateOnFocus: true, refreshInterval: 30000 }
  )
}

export function useStudentDetails(studentId?: string) {
  return useSWR<import('@/components/student-details-modal').StudentDetailsData>(
    studentId ? `/api/students/${encodeURIComponent(studentId)}/details?fullHistory=true` : null,
    fetcher, defaultSWRConfig,
  )
}

export function useStudentServingProgress(studentId?: string) {
  return useSWR<import('@/components/student-serving-history').StudentServingProgress>(
    studentId ? `/api/sunday-school/progress?studentId=${encodeURIComponent(studentId)}` : null,
    fetcher, defaultSWRConfig,
  )
}

export function useSundaySchoolMeetingHistory(viewerId?: string, cursor?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  const url = `/api/sunday-school/servants-meetings/history?${params}`
  return useSWR<import('@/types/sunday-school-meeting-history').MeetingHistoryList>(
    viewerId ? [url, viewerId] : null,
    ([endpoint]: [string, string]) => fetcher(endpoint),
    { ...defaultSWRConfig, revalidateOnFocus: true, revalidateOnMount: true }
  )
}

export function useSundaySchoolMeetingHistoryDetail(viewerId?: string, meetingId?: string) {
  const url = `/api/sunday-school/servants-meetings/history?${new URLSearchParams({ meetingId: meetingId ?? '' })}`
  return useSWR<import('@/types/sunday-school-meeting-history').MeetingHistoryDetail>(
    viewerId && meetingId ? [url, viewerId] : null,
    ([endpoint]: [string, string]) => fetcher(endpoint),
    { ...defaultSWRConfig, revalidateOnFocus: true, revalidateOnMount: true }
  )
}

/** Personal class calendar links are requested explicitly, never prefetched. */
export function useLessonCalendarSubscription(classId: string) {
  return useSWRMutation<{ feedUrl: string; className: string }>(
    classId ? `/api/sunday-school/classes/${encodeURIComponent(classId)}/lesson-calendar` : null,
    async (url: string) => {
      const response = await fetch(url, { method: 'POST' })
      if (!response.ok) throw new Error('Could not prepare class calendar')
      return response.json()
    },
  )
}

export function useBirthdayCalendarSubscription(classId: string) {
  return useSWRMutation<{ feedUrl: string; className: string }>(
    classId ? `/api/sunday-school/classes/${encodeURIComponent(classId)}/birthday-calendar` : null,
    async (url: string) => {
      const response = await fetch(url, { method: 'POST' })
      if (!response.ok) throw new Error('Could not prepare class calendar')
      return response.json()
    },
  )
}

/** Contact details are loaded only while a birthday action dialog is open. */
export function useBirthdayTextContact(childId: string, viewerId?: string) {
  return useSWR<{ cellPhone: string | null }>(
    viewerId ? [`/api/sunday-school/children/${encodeURIComponent(childId)}`, viewerId] : null,
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, revalidateOnMount: true, revalidateOnFocus: true, dedupingInterval: 0, keepPreviousData: false },
  )
}

// Identity-scoped attendance polling: refreshes QR marks without replacing local edits.
export function useSundaySchoolQrAttendance(sessionId?: string, viewerId?: string) {
  return useSWR<import('@/types/sunday-school').SundaySchoolSessionAttendance>(
    sessionId && viewerId ? [`/api/sunday-school/sessions/${encodeURIComponent(sessionId)}/attendance`, viewerId] : null,
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, refreshInterval: 5000, revalidateOnFocus: true, shouldRetryOnError: false },
  )
}
export interface PublicAttendanceCheckInData {
  className: string; date: string; opensAt: string; expiresAt: string; state: 'upcoming' | 'open' | 'closed'
}
export function usePublicAttendanceCheckIn(token: string) {
  return useSWR<PublicAttendanceCheckInData>(token ? ['/api/public/attendance-check-in', token] : null,
    async ([url, value]: [string, string]) => {
      const response = await fetch(url, { headers: { 'X-Attendance-Check-In': value }, cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Please ask your servant to help you check in.')
      return data
    }, { revalidateOnFocus: true, refreshInterval: 15000, shouldRetryOnError: false })
}

// Key by the signed-in identity so another account never inherits visibility.
export function usePrepGuideAccess(viewerId?: string) {
  return useSWR<{ allowed: boolean }>(
    viewerId ? ['/api/guides/servants-prep/access', viewerId] : null,
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, revalidateOnFocus: true, revalidateOnMount: true, shouldRetryOnError: false },
  )
}

/** Private addresses are requested only while the planner is open. */
export function useVisitationMap(viewerId?: string) {
  return useSWR<import('@/types/visitation-map').VisitationMapResponse>(
    viewerId ? ['/api/sunday-school/children/visitation-map', viewerId] : null,
    ([url]: [string, string]) => fetcher(url),
    { ...defaultSWRConfig, revalidateOnMount: true, revalidateOnFocus: true, refreshInterval: 60000, dedupingInterval: 0, keepPreviousData: false, shouldRetryOnError: false },
  )
}
