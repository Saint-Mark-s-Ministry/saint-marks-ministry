import type { SundaySchoolHomeworkWeek } from '@/types/sunday-school'

export function compareHomeworkNames(a: { firstName: string; lastName: string }, b: { firstName: string; lastName: string }, sortBy: 'firstName' | 'lastName') {
  const secondary = sortBy === 'firstName' ? 'lastName' : 'firstName'
  return a[sortBy].localeCompare(b[sortBy]) || a[secondary].localeCompare(b[secondary])
}

export function recentHomeworkWeeks(weeks: SundaySchoolHomeworkWeek[], today = new Date().toISOString().slice(0, 10)) {
  return weeks.filter(week => week.homework && week.dueDate.slice(0, 10) <= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(-6)
}
