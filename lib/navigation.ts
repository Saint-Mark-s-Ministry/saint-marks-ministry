import type { UserRole } from '@prisma/client'
import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  BookOpen,
  BookOpenCheck,
  BookOpenText,
  ContactRound,
  CalendarCheck,
  ChartLine,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Cross,
  FileText,
  Folder,
  GraduationCap,
  CircleHelp,
  HandHeart,
  Home,
  Inbox,
  Layers,
  MessageSquare,
  Megaphone,
  Presentation,
  School,
  Settings,
  SlidersHorizontal,
  Tent,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  canAdministerSundaySchool,
  canManageAllUsers,
  canManageEnrollments,
  canReviewServantApplications,
  canViewRegistrations,
  isAdmin,
  canViewGuides,
} from '@/lib/roles'
import { defaultDashboardPath, type DashboardUser } from '@/lib/dashboard-navigation'
import { GUIDES_HREF } from '@/lib/guides'

/**
 * The app shell's navigation, by ministry and role.
 *
 * The sidebar, the phone tab bar and its "More" sheet all read from this, so
 * every destination is one click away on desktop and the same list appears on
 * phones. This only decides what links to show — every page still guards
 * itself, and Sunday School authority is re-derived on the server.
 */

export type Ministry = 'prep' | 'sunday-school'

/** The Katameros and Synaxarium (Coptic IO): reference content for every role, in both ministries. */
export const DAILY_READINGS_HREF = '/dashboard/readings'

const RETREAT_NAV_ITEM: NavItem = {
  href: '/dashboard/retreat',
  label: 'Retreat registration',
  icon: Tent,
}

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Shown as one of the phone tab bar's four slots. */
  tab?: boolean
  /** Short label for the tab bar, when the full one is too long. */
  tabLabel?: string
  /** Other paths that belong to this destination, such as a hub's tab pages. */
  also?: string[]
  /** Something waiting there (e.g. classes missing attendance), shown as a count. */
  badge?: number
}

export interface NavGroup {
  /** Uppercase group heading; the first group has none. */
  label?: string
  items: NavItem[]
}

export interface NavUser extends DashboardUser {
  retreatAvailable?: boolean
  canAccessContactBook?: boolean
  isAsyncStudent?: boolean
  sundaySchool?: { hasAccess: boolean; isCoordinator: boolean; hasHomeworkAccess?: boolean } | null
}

export interface MinistryOption {
  id: Ministry
  name: string
  href: string
}

export function ministryForPath(pathname: string): Ministry {
  return pathname === '/dashboard/servants' ||
    pathname.startsWith('/dashboard/servants/') ||
    pathname === '/dashboard/parent'
    ? 'sunday-school'
    : 'prep'
}

export const MINISTRY_NAMES: Record<Ministry, string> = {
  prep: 'Servants Prep',
  'sunday-school': 'Sunday School',
}

/** Where someone lands in the prep program; mentors have their own dashboard. */
export function prepHome(role: UserRole): string {
  if (role === 'MENTOR') return '/dashboard/mentor'
  if (role === 'STUDENT') return '/dashboard/student'
  if (role === 'PARENT') return '/dashboard/parent'
  return '/dashboard/admin'
}

/**
 * The ministries this person can open, in switcher order. With one, the
 * switcher becomes a plain label. People with both modes see their default
 * first; a SERVANT and a PARENT have only one.
 */
export function availableMinistries(user: NavUser): MinistryOption[] {
  const hasSundaySchool = user.sundaySchool?.hasAccess ?? false
  if (user.role === 'SERVANT') {
    return [{ id: 'sunday-school', name: MINISTRY_NAMES['sunday-school'], href: '/dashboard/servants' }]
  }
  const prep: MinistryOption = { id: 'prep', name: MINISTRY_NAMES.prep, href: prepHome(user.role) }
  if (user.role === 'PARENT') {
    return [{ id: 'sunday-school', name: MINISTRY_NAMES['sunday-school'], href: '/dashboard/parent' }]
  }
  if (hasSundaySchool && (isAdmin(user.role) || user.role === 'MENTOR')) {
    const sundaySchool: MinistryOption = { id: 'sunday-school', name: MINISTRY_NAMES['sunday-school'], href: '/dashboard/servants' }
    return defaultDashboardPath(user) === sundaySchool.href ? [sundaySchool, prep] : [prep, sundaySchool]
  }
  return [prep]
}

/** Pages that belong to neither ministry; people with both see their default around them. */
const SHARED_PAGES = new Set(['/settings', '/dashboard', '/dashboard/contact-book', DAILY_READINGS_HREF, GUIDES_HREF])

/**
 * The ministry the shell shows. Someone with one ministry stays in it on
 * shared pages; someone with both keeps their selected ministry on shared pages,
 * falling back to their default when no preference has been saved.
 */
export function resolveMinistry(user: NavUser, pathname: string, preferred?: Ministry): Ministry {
  const options = availableMinistries(user)
  if (options.length === 1) return options[0].id
  if (SHARED_PAGES.has(pathname)) return options.find(option => option.id === preferred)?.id ?? options[0].id
  return ministryForPath(pathname)
}

function prepAdminNav(role: UserRole): NavGroup[] {
  const people: NavItem[] = [{ href: '/dashboard/admin/async-students', label: 'Async students', icon: Clock }]
  if (canManageEnrollments(role)) people.push({ href: '/dashboard/admin/enrollments', label: 'Roster', icon: ClipboardList })
  if (canViewRegistrations(role)) people.push({ href: '/dashboard/admin/registrations', label: 'Registrations', icon: Inbox })
  if (canManageAllUsers(role)) people.push({ href: '/dashboard/admin/users', label: 'Users', icon: UserCog })

  const workspace: NavItem[] = [
    RETREAT_NAV_ITEM,
    { href: '/dashboard/files', label: 'Files', icon: Folder },
    { href: '/dashboard/admin/feedback', label: 'Feedback', icon: MessageSquare },
  ]
  if (canManageAllUsers(role)) workspace.push({ href: '/dashboard/admin/activity', label: 'Activity', icon: Activity })
  workspace.push({ href: '/dashboard/admin/settings', label: 'Settings', icon: Settings })

  return [
    {
      items: [
        { href: '/dashboard/admin', label: 'Dashboard', icon: Home, tab: true, tabLabel: 'Home' },
        { href: '/dashboard/admin/attendance', label: 'Attendance', icon: ClipboardCheck, tab: true },
        { href: '/dashboard/admin/students', label: 'Students', icon: Users, tab: true },
        { href: '/dashboard/admin/exams', label: 'Exams', icon: FileText },
        { href: '/dashboard/admin/exam-monitoring', label: 'Exam Monitoring', icon: Activity },
        { href: '/dashboard/admin/curriculum', label: 'Curriculum', icon: BookOpen },
        { href: '/dashboard/admin/confession', label: 'Confession', icon: Cross, tab: true },
        { href: '/dashboard/admin/mentees', label: 'Mentees', icon: UserCheck },
      ],
    },
    { label: 'People', items: people },
    { label: 'Workspace', items: workspace },
  ]
}

function sundaySchoolNav(user: NavUser): NavGroup[] {
  const role = user.role
  const ssAdmin = canAdministerSundaySchool(role)
  const coordinates = ssAdmin || (user.sundaySchool?.isCoordinator ?? false)

  // One destination per job. Care, Lessons and Attendance are hubs: their
  // tab pages keep their own URLs so old links and notifications still work.
  const main: NavItem[] = [
    { href: '/dashboard/servants', label: 'Home', icon: Home, tab: true },
    {
      href: '/dashboard/servants/attendance',
      label: 'Attendance',
      icon: ClipboardCheck,
      tab: true,
      also: ['/dashboard/servants/servant-attendance'],
    },
    { href: '/dashboard/servants/roster', label: 'Children', icon: Users, tab: true, also: ['/dashboard/servants/children'] },
    {
      href: '/dashboard/servants/care',
      label: 'Care',
      icon: HandHeart,
      also: ['/dashboard/servants/visitations', '/dashboard/servants/birthdays'],
    },
    {
      href: '/dashboard/servants/lessons',
      label: 'Lessons',
      icon: Presentation,
      tab: true,
      also: user.sundaySchool?.hasHomeworkAccess ? ['/dashboard/servants/homework'] : undefined,
    },
    { href: '/dashboard/servants/memorization', label: 'Memorization', icon: BookOpenCheck },
  ]

  const ministry: NavItem[] = coordinates
    ? [
        { href: '/dashboard/servants/classes', label: 'Classes & servants', icon: School },
        { href: '/dashboard/servants/child-registrations', label: 'Registration requests', icon: UserPlus },
        { href: '/dashboard/servants/servant-attendance/meetings', label: 'Servants meetings', icon: CalendarCheck },
        { href: '/dashboard/servants/reports', label: 'Reports', icon: ChartLine },
      ]
    : []

  const admin: NavItem[] = []
  if (ssAdmin) admin.push({ href: '/dashboard/servants/age-groups', label: 'Age groups', icon: Layers })
  if (canReviewServantApplications(role)) {
    admin.push({ href: '/dashboard/servants/servant-applications', label: 'Servant applications', icon: HandHeart })
  }
  if (canManageAllUsers(role)) admin.push({ href: '/dashboard/servants/users', label: 'Users', icon: UserCog })
  if (canManageAllUsers(role)) admin.push({ href: '/dashboard/servants/activity', label: 'Activity', icon: Activity })

  const groups: NavGroup[] = [{ items: main }]
  if (ministry.length > 0) groups.push({ label: 'Ministry', items: ministry })
  if (admin.length > 0) groups.push({ label: 'Admin', items: admin })
  groups.push({
    label: 'Community',
    items: [
      // Coordinators find meetings under Ministry; everyone else checks in and reviews them here.
      ...(coordinates ? [] : [{ href: '/dashboard/servants/servant-attendance/meetings', label: 'Servants meetings', icon: CalendarCheck }]),
      { href: '/dashboard/servants/feedback', label: 'Ideas & feedback', icon: MessageSquare },
    ],
  })
  return groups
}

function ministryNavigationFor(user: NavUser, ministry: Ministry): NavGroup[] {
  const role = user.role

  if (ministry === 'sunday-school' && (role === 'SERVANT' || user.sundaySchool?.hasAccess)) {
    return sundaySchoolNav(user)
  }

  switch (role) {
    case 'STUDENT': {
      const groups: NavGroup[] = [
        {
          items: [
            { href: '/dashboard/student', label: 'My progress', icon: Home, tab: true, tabLabel: 'Progress' },
            { href: '/dashboard/student/lessons', label: 'My lessons', icon: BookOpen, tab: true, tabLabel: 'Lessons' },
            { href: '/dashboard/student/class-lessons', label: 'Class lessons', icon: Presentation, tab: true, tabLabel: 'Class' },
            { href: '/dashboard/student/exams', label: 'Live Exam', icon: CalendarCheck },
            { href: '/dashboard/student/makeup-exams', label: 'Makeup exams', icon: CalendarCheck },
            { href: '/dashboard/student/confession', label: 'Confession', icon: Cross },
            ...(user.retreatAvailable ? [RETREAT_NAV_ITEM] : []),
            { href: '/dashboard/files', label: 'Files', icon: Folder, tab: true },
          ],
        },
      ]
      if (user.isAsyncStudent) {
        groups.push({
          label: 'Async student',
          items: [
            { href: '/dashboard/student/attendance-slip', label: 'Attendance slip', icon: FileText },
            { href: '/dashboard/student/sunday-school', label: 'Sunday School', icon: ClipboardCheck },
          ],
        })
      }
      groups.push({
        label: 'Account',
        items: [
          { href: '/dashboard/student/application', label: 'Application', icon: GraduationCap },
          { href: '/settings', label: 'My account', icon: SlidersHorizontal },
        ],
      })
      return groups
    }
    case 'MENTOR':
      return [
        {
          items: [
            { href: '/dashboard/mentor', label: 'Dashboard', icon: Home, tab: true, tabLabel: 'Home' },
            { href: '/dashboard/mentor/my-mentees', label: 'My mentees', icon: Users, tab: true, tabLabel: 'Mentees' },
            { href: '/dashboard/files', label: 'Files', icon: Folder, tab: true },
          ],
        },
      ]
    case 'PARENT':
      return [
        {
          items: [
            { href: '/dashboard/parent', label: 'My children', icon: Users, tab: true, tabLabel: 'Children' },
            { href: '/dashboard/parent?register=1', label: 'Register a child', icon: UserPlus, tab: true, tabLabel: 'Register' },
          ],
        },
        { label: 'Account', items: [{ href: '/settings', label: 'My account', icon: SlidersHorizontal, tab: true, tabLabel: 'Account' }] },
      ]
    case 'SERVANT':
      return sundaySchoolNav(user)
    default:
      return prepAdminNav(role)
  }
}

/** Dashboards match exactly; everything else also matches its sub-routes. */
export function isNavItemActive(href: string, pathname: string, search = ''): boolean {
  const [path, query] = href.split('?')
  if (query) return pathname === path && new URLSearchParams(search).toString().includes(query)
  if (
    path === '/dashboard/admin' ||
    path === '/dashboard/mentor' ||
    path === '/dashboard/student' ||
    path === '/dashboard/servants' ||
    path === '/dashboard/parent'
  ) {
    return pathname === path && !search.includes('register=1')
  }
  return pathname === path || pathname.startsWith(path + '/')
}

/**
 * The one nav item the current page belongs to: the most specific match
 * across each item's own href and the pages listed in `also`.
 */
export function currentNavItem(groups: NavGroup[], pathname: string, search = ''): NavItem | null {
  let best: NavItem | null = null
  let bestLength = -1
  for (const item of groups.flatMap((g) => g.items)) {
    for (const href of [item.href, ...(item.also ?? [])]) {
      if (!isNavItemActive(href, pathname, search)) continue
      if (href.length > bestLength) {
        best = item
        bestLength = href.length
      }
    }
  }
  return best
}

/** The breadcrumb's page name for the current path, from the nav. */
export function currentNavLabel(groups: NavGroup[], pathname: string, search = ''): string | null {
  return currentNavItem(groups, pathname, search)?.label ?? null
}

/** Super Admins use Users; the directory is for explicitly approved other users. */
export function navigationFor(user: NavUser, ministry: Ministry): NavGroup[] {
  const groups = ministryNavigationFor(user, ministry)
  groups.push({ label: 'Church', items: [{ href: DAILY_READINGS_HREF, label: 'Daily readings', icon: BookOpenText }] })
  if (user.role !== 'SUPER_ADMIN' && user.canAccessContactBook) {
    groups.push({ label: 'Directory', items: [{ href: '/dashboard/contact-book', label: 'Contact Book', icon: ContactRound }] })
  }
  if (canViewGuides(user.role)) groups.push({ label: 'Help', items: [{ href: GUIDES_HREF, label: 'Guides', icon: CircleHelp }] })
  const inSundaySchool = ministry === 'sunday-school' || user.role === 'SERVANT' || user.role === 'PARENT'
  groups.push({ label: 'Updates', items: [{
    href: inSundaySchool ? '/dashboard/servants/whats-new' : '/dashboard/whats-new',
    label: 'What’s new',
    icon: Megaphone,
  }] })
  return groups
}
