import { expect, it } from 'vitest'
import { compareHomeworkNames, recentHomeworkWeeks } from '@/lib/homework-display'
import type { SundaySchoolHomeworkWeek } from '@/types/sunday-school'
it('sorts first or last name with a tie breaker', () => {
 const a = { firstName: 'Zoe', lastName: 'Adams' }, b = { firstName: 'Amy', lastName: 'Brown' }
 expect(compareHomeworkNames(a, b, 'firstName')).toBeGreaterThan(0)
 expect(compareHomeworkNames(a, b, 'lastName')).toBeLessThan(0)
 expect(compareHomeworkNames(a, { ...a, lastName: 'Brown' }, 'firstName')).toBeLessThan(0)
})
it('selects six due assigned weeks oldest first and excludes empty and future weeks', () => {
 const weeks = Array.from({ length: 9 }, (_, i) => ({ dueDate: `2026-11-0${i + 1}`, homework: i === 1 ? null : {} })) as SundaySchoolHomeworkWeek[]
 expect(recentHomeworkWeeks(weeks.reverse(), '2026-11-08').map(w => w.dueDate)).toEqual(['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'])
})
