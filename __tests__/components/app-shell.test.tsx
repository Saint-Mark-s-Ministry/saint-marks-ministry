import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SundaySchoolLevel, UserRole } from '@prisma/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  pathname: '/dashboard/servants',
  classes: [] as { id: string; name: string; level: SundaySchoolLevel; isActive: boolean }[],
  push: vi.fn(),
  openExams: [] as { id: string }[],
  reminders: [] as { classId: string }[],
  user: {} as Record<string, unknown> | undefined,
  status: 'authenticated' as 'authenticated' | 'loading' | 'unauthenticated',
}))

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: mocks.status === 'authenticated' ? { user: mocks.user } : null, status: mocks.status }),
  signOut: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push }),
}))

vi.mock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light', setTheme: vi.fn() }),
}))

vi.mock('@/components/notifications/notification-bell', () => ({
  NotificationBell: () => <button type="button">Notifications</button>,
}))

vi.mock('@/components/sunday-school-attendance-reminder-banner', () => ({
  SundaySchoolAttendanceReminderBanner: () => null,
}))

vi.mock('@/components/annual-mentor-reminder-banner', () => ({
  AnnualMentorReminderBanner: () => null,
}))

vi.mock('@/lib/swr', () => ({
  useDigitalExams: () => ({ data: { exams: mocks.openExams } }),
  useRetreatAvailability: () => ({ data: { available: false } }),
  useAcademicYears: () => ({ data: [{ id: 'y', name: '2026-2027', isActive: true }] }),
  useSundaySchoolClasses: () => ({ data: mocks.classes }),
  useSundaySchoolAttendanceReminders: (userId?: string) => ({ data: userId ? { reminders: mocks.reminders } : undefined }),
  useSundaySchoolAgeGroups: () => ({ data: [] }),
}))

import { AppShell } from '@/components/shell/app-shell'

const sidebar = () => screen.getByRole('complementary', { name: 'Main' })

describe('AppShell', () => {
  afterEach(() => vi.restoreAllMocks())

  beforeEach(() => {
    window.localStorage.clear()
    mocks.reminders = []
    mocks.classes = []
    window.sessionStorage.clear()
    mocks.pathname = '/dashboard/servants'
    mocks.status = 'authenticated'
    mocks.push.mockClear()
    mocks.openExams = []
    mocks.user = {
      id: 'priest-1',
      name: 'Rev. Fr. Daniel Abdel-Maseih',
      role: UserRole.PRIEST,
      profileImageUrl: null,
      sundaySchool: { hasAccess: true, isCoordinator: false },
    }
  })

  it('keeps the Sunday School class visible when opening Daily readings', () => {
    mocks.classes = [{ id: 'tenth', name: '10th Grade', level: SundaySchoolLevel.GRADE_10, isActive: true }]
    const { rerender } = render(<AppShell>page</AppShell>)
    expect(within(sidebar()).getByRole('group', { name: 'Your class' })).toHaveTextContent('10th Grade')

    mocks.pathname = '/dashboard/readings'
    rerender(<AppShell>readings</AppShell>)
    expect(within(sidebar()).getByRole('group', { name: 'Your class' })).toHaveTextContent('10th Grade')
    expect(within(sidebar()).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/dashboard/servants')
  })

  it('restores the Sunday School context when reloading Daily readings', () => {
    mocks.classes = [{ id: 'tenth', name: '10th Grade', level: SundaySchoolLevel.GRADE_10, isActive: true }]
    window.sessionStorage.setItem('active-ministry:priest-1', 'sunday-school')
    mocks.pathname = '/dashboard/readings'
    render(<AppShell>readings</AppShell>)
    expect(within(sidebar()).getByRole('group', { name: 'Your class' })).toHaveTextContent('10th Grade')
    expect(within(sidebar()).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/dashboard/servants')
  })

  it('collapses and expands the sidebar and remembers the choice', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<AppShell>page</AppShell>)
    const collapse = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(collapse).toHaveAttribute('aria-controls', 'app-sidebar')
    expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await user.click(collapse)
    expect(sidebar()).toHaveAttribute('data-rail', 'true')
    expect(window.localStorage.getItem('sidebar-rail')).toBe('1')
    expect(within(sidebar()).getByRole('link', { name: 'Attendance' })).toBeInTheDocument()

    unmount()
    render(<AppShell>page</AppShell>)
    const expand = screen.getByRole('button', { name: 'Expand sidebar' })
    expect(expand).toHaveAttribute('aria-expanded', 'false')
    await user.click(expand)
    expect(sidebar()).toHaveAttribute('data-rail', 'false')
    expect(window.localStorage.getItem('sidebar-rail')).toBe('0')
  })

  it('starts expanded when no sidebar preference is saved', () => {
    render(<AppShell>page</AppShell>)
    expect(sidebar()).toHaveAttribute('data-rail', 'false')
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('still toggles when preference storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Unavailable') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Unavailable') })
    render(<AppShell>page</AppShell>)
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(sidebar()).toHaveAttribute('data-rail', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(sidebar()).toHaveAttribute('data-rail', 'false')
  })

  it('preserves contact-book filters on that page and clears them on navigation away', () => {
    window.sessionStorage.setItem('contact-book-filters:viewer', JSON.stringify({ grade: 'GRADE_1' }))
    window.sessionStorage.setItem('contact-book-filters:view-as', JSON.stringify({ role: 'PARENT' }))
    window.sessionStorage.setItem('other-preference', 'keep')
    mocks.pathname = '/dashboard/contact-book'
    const { rerender } = render(<AppShell>page</AppShell>)
    expect(window.sessionStorage.getItem('contact-book-filters:viewer')).not.toBeNull()
    mocks.pathname = '/dashboard/servants/roster'
    rerender(<AppShell>page</AppShell>)
    expect(window.sessionStorage.getItem('contact-book-filters:viewer')).toBeNull()
    expect(window.sessionStorage.getItem('contact-book-filters:view-as')).toBeNull()
    expect(window.sessionStorage.getItem('other-preference')).toBe('keep')
  })

  it('shows loading feedback even when the guarded page renders nothing', () => {
    mocks.status = 'loading'
    const { rerender } = render(<AppShell>{null}</AppShell>)
    expect(screen.getByRole('status')).toHaveTextContent('Loading page…')

    mocks.status = 'authenticated'
    rerender(<AppShell>Loaded page</AppShell>)
    expect(screen.queryByText('Loading page…')).not.toBeInTheDocument()
    expect(screen.getByText('Loaded page')).toBeInTheDocument()
  })

  it('shows the student exam link only while an eligible exam is open', () => {
    mocks.pathname = '/dashboard/student'
    mocks.user = { id: 'student-1', name: 'Student', role: UserRole.STUDENT }
    const { rerender } = render(<AppShell>page</AppShell>)
    expect(within(sidebar()).queryByRole('link', { name: 'Live Exam' })).not.toBeInTheDocument()
    mocks.openExams = [{ id: 'open-exam' }]
    rerender(<AppShell>page</AppShell>)
    expect(within(sidebar()).getByRole('link', { name: 'Live Exam' })).toHaveAttribute('href', '/dashboard/student/exams')
    mocks.openExams = []
    rerender(<AppShell>page</AppShell>)
    expect(within(sidebar()).queryByRole('link', { name: 'Live Exam' })).not.toBeInTheDocument()
  })

  it('counts classes still missing attendance on the Attendance menu item', () => {
    mocks.user = { ...mocks.user, id: 'servant-1', role: UserRole.SERVANT, name: 'Mina Servant' }
    mocks.reminders = [{ classId: 'a' }, { classId: 'b' }]
    render(<AppShell>page</AppShell>)
    expect(within(sidebar()).getByRole('link', { name: 'Attendance, 2 waiting' })).toHaveAttribute('href', '/dashboard/servants/attendance')
  })

  it('files servant attendance under Attendance for priests', () => {
    mocks.pathname = '/dashboard/servants/servant-attendance'
    render(<AppShell>page</AppShell>)
    expect(within(sidebar()).getByRole('link', { name: 'Attendance' })).toHaveAttribute('aria-current', 'page')
  })

  it('keeps ministry tools away from a servant who is not a coordinator', () => {
    mocks.user = { ...mocks.user, role: UserRole.SERVANT, name: 'Mina Servant' }
    render(<AppShell>page</AppShell>)
    expect(within(sidebar()).getByRole('link', { name: 'Attendance' })).toBeInTheDocument()
    expect(within(sidebar()).queryByRole('link', { name: 'Registration requests' })).not.toBeInTheDocument()
  })

  it('uses meaningful initials for long clerical names', () => {
    render(<AppShell>page</AppShell>)
    expect(within(sidebar()).getByText('DA')).toBeInTheDocument()
    expect(within(sidebar()).queryByText('RFDA')).not.toBeInTheDocument()
  })

  it('switches the accent to Sunday School and marks the current page', () => {
    mocks.pathname = '/dashboard/servants/roster'
    const { container } = render(<AppShell>page</AppShell>)
    expect(container.querySelector('[data-ministry]')).toHaveAttribute('data-ministry', 'sunday-school')
    expect(within(sidebar()).getByRole('link', { name: 'Children' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Sunday SchoolChildren')
  })

  it('lets someone in both ministries switch between them', async () => {
    mocks.pathname = '/dashboard/admin'
    mocks.user = { ...mocks.user, role: UserRole.SUPER_ADMIN, name: 'Kamal Youssef' }
    render(<AppShell>page</AppShell>)
    await userEvent.click(within(sidebar()).getByRole('button', { name: /Switch ministry/ }))
    const menu = await screen.findByRole('menu')
    expect(document.body).not.toHaveAttribute('data-scroll-locked')
    expect(within(menu).getByRole('menuitem', { name: /Sunday School/ })).toHaveAttribute('href', '/dashboard/servants')
    expect(within(menu).getByRole('menuitem', { name: /Servants Prep/ })).toHaveAttribute('href', '/dashboard/admin')
  })

  it('shows the platform shortcut on desktop and hides it on phone layouts', async () => {
    vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('Win32')
    mocks.pathname = '/dashboard/admin'
    mocks.user = { ...mocks.user, role: UserRole.SUPER_ADMIN }
    render(<AppShell>page</AppShell>)

    expect(within(sidebar()).getByRole('button', { name: 'Search (Ctrl+K)' })).toHaveTextContent('Ctrl+K')

    await userEvent.click(within(sidebar()).getByRole('button', { name: /Switch ministry/ }))
    const shortcut = within(await screen.findByRole('menu')).getByText('Ctrl+2')

    expect(shortcut).toHaveClass('hidden', 'md:inline')
  })

  it('shows the Command shortcut for Search on Mac', () => {
    vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel')
    render(<AppShell>page</AppShell>)

    expect(within(sidebar()).getByRole('button', { name: 'Search (⌘K)' })).toHaveTextContent('⌘K')
  })

  it('closes the ministry menu once the other ministry renders', async () => {
    mocks.pathname = '/dashboard/admin'
    mocks.user = { ...mocks.user, role: UserRole.SUPER_ADMIN }
    const { rerender } = render(<AppShell>page</AppShell>)
    await userEvent.click(within(sidebar()).getByRole('button', { name: /Switch ministry/ }))
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    mocks.pathname = '/dashboard/servants'
    rerender(<AppShell>page</AppShell>)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('shows a plain label, not a switcher, with one ministry', () => {
    mocks.user = { ...mocks.user, role: UserRole.SERVANT }
    render(<AppShell>page</AppShell>)
    expect(within(sidebar()).queryByRole('button', { name: /Switch ministry/ })).not.toBeInTheDocument()
  })

  it('jumps between ministries with Command+1 and Command+2', async () => {
    mocks.pathname = '/dashboard/admin'
    mocks.user = { ...mocks.user, role: UserRole.SUPER_ADMIN }
    render(<AppShell>page</AppShell>)
    await userEvent.keyboard('{Meta>}2{/Meta}')
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/servants')
  })

  it('leaves sign-in and public pages without the shell', () => {
    mocks.pathname = '/login'
    render(<AppShell>page</AppShell>)
    expect(screen.queryByRole('complementary', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.getByText('page')).toBeInTheDocument()
  })

  it('does not crash on public pages when a revoked session has no user', () => {
    mocks.pathname = '/login'
    mocks.user = undefined
    render(<AppShell>Sign in</AppShell>)
    expect(screen.getByText('Sign in')).toBeInTheDocument()
  })

  it('shows the active academic year in prep mode', () => {
    mocks.pathname = '/dashboard/admin'
    mocks.user = { ...mocks.user, role: UserRole.SUPER_ADMIN }
    render(<AppShell>page</AppShell>)
    expect(screen.getByTitle('Academic year')).toHaveTextContent('Active academic year: 2026–2027')
  })
})
