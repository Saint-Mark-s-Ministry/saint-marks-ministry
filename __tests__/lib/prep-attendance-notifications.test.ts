import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  claim: vi.fn(), create: vi.fn(), subscriptions: vi.fn(), push: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma: {
  studentEnrollment: { findMany: async () => [{ studentId: 'student', mentorId: 'mentor' }] },
  pushSubscription: { findMany: mocks.subscriptions },
  $transaction: (callback: (tx: unknown) => Promise<unknown>) => callback({
    prepAttendanceNotice: { createMany: mocks.claim },
    notification: { create: mocks.create },
  }),
} }))
vi.mock('web-push', () => ({ default: {
  setVapidDetails: vi.fn(), sendNotification: mocks.push, WebPushError: class extends Error {},
} }))

const rollCall = {
  lessonId: 'liturgy', lessonTitle: 'Divine Liturgy II', lessonDate: '12/18/2026',
  studentRecords: [{ studentId: 'student', studentName: 'Student', status: 'PRESENT' }],
}

describe('Prep attendance alerts', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.resetAllMocks()
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'public')
    vi.stubEnv('VAPID_PRIVATE_KEY', 'private')
    mocks.create.mockResolvedValue({ id: 'notice' })
    mocks.subscriptions.mockResolvedValue([{ endpoint: 'https://push.test', p256dh: 'key', auth: 'auth' }])
  })
  afterEach(() => vi.unstubAllEnvs())

  it('creates one bell item and push when three overlapping saves finish the same lesson', async () => {
    const { notifyAttendanceRecorded } = await import('@/lib/notifications')
    mocks.claim.mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 })
    await Promise.all(Array.from({ length: 3 }, () => notifyAttendanceRecorded(rollCall)))
    expect(mocks.claim).toHaveBeenCalledWith({
      data: [{ lessonId: 'liturgy', userId: 'mentor' }], skipDuplicates: true,
    })
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.push).toHaveBeenCalledOnce()
    expect(JSON.parse(mocks.push.mock.calls[0][1])).toMatchObject({ tag: 'prep-attendance:liturgy' })
  })

  it('retains the bell item when attendance push is muted', async () => {
    const { notifyAttendanceRecorded } = await import('@/lib/notifications')
    mocks.claim.mockResolvedValue({ count: 1 })
    mocks.subscriptions.mockResolvedValue([])
    await notifyAttendanceRecorded(rollCall)
    expect(mocks.create).toHaveBeenCalledOnce()
    expect(mocks.push).not.toHaveBeenCalled()
    expect(mocks.subscriptions).toHaveBeenCalledWith({
      where: { userId: 'mentor', user: { mutedPushCategories: { none: { category: 'attendance' } } } },
    })
  })
})
