import { describe, expect, it } from 'vitest'
import { canAddRetreatSlip, parseRetreatDate, retreatCalendarDay, retreatRegistrationStatus } from '@/lib/retreat-schedule'

const event = {
  opensOn: new Date('2027-03-12'),
  closesOn: new Date('2027-03-14'),
  startsOn: new Date('2027-03-19'),
}

describe('Servants Prep retreat schedule', () => {
  it('opens and closes at Eastern midnight across daylight saving time', () => {
    const statusAt = (time: string) => retreatRegistrationStatus(event, retreatCalendarDay(new Date(time)))

    expect(statusAt('2027-03-12T04:59:59Z')).toBe('upcoming')
    expect(statusAt('2027-03-12T05:00:00Z')).toBe('open')
    expect(statusAt('2027-03-15T03:59:59Z')).toBe('open')
    expect(statusAt('2027-03-15T04:00:00Z')).toBe('closed')
  })

  it('keeps unscheduled legacy retreats closed and permits a late slip until the retreat starts', () => {
    expect(retreatRegistrationStatus({ startsOn: null, opensOn: null, closesOn: null }, new Date())).toBe('unscheduled')
    expect(canAddRetreatSlip(event, new Date('2027-03-18'))).toBe(true)
    expect(canAddRetreatSlip(event, new Date('2027-03-19'))).toBe(false)
  })

  it('rejects calendar dates that JavaScript would silently normalize', () => {
    expect(parseRetreatDate('2027-02-29')).toBeNull()
    expect(parseRetreatDate('2028-02-29')).toEqual(new Date('2028-02-29'))
    expect(parseRetreatDate('2027-01-01T00:00:00Z')).toBeNull()
  })
})
