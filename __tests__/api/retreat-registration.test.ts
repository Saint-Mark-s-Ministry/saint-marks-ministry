import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/retreat-registration/route'
import { sendGuestCode } from '@/lib/retreat-guest'

const mocks = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    user: { findUnique: vi.fn() },
    retreat: { findUnique: vi.fn() },
    retreatRegistration: { createMany: vi.fn(), updateMany: vi.fn() },
    retreatGuestCode: { deleteMany: vi.fn(), upsert: vi.fn() },
  }
  return { tx, viewer: vi.fn(), sendEmail: vi.fn() }
})

vi.mock('next/server', async importOriginal => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { ...mocks.tx, $transaction: (callback: (tx: typeof mocks.tx) => unknown) => callback(mocks.tx) },
}))
vi.mock('@/lib/retreat-registration-access', () => ({ getRetreatViewer: mocks.viewer }))
vi.mock('@/lib/retreat-registration-sheets', () => ({ scheduleRetreatSheetSync: vi.fn() }))
vi.mock('@/lib/api-utils', () => ({ handleApiError: (error: unknown) => { throw error } }))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: () => ({ allowed: true }) }))
vi.mock('@/lib/mail/send', () => ({ sendEmail: mocks.sendEmail }))

function register(extra: Record<string, string> = {}) {
  const fields = {
    retreatKey: 'spring',
    firstName: 'Test',
    lastName: 'Attendee',
    phone: '555-0100',
    shirtSize: 'M',
    crewneckSize: 'L',
    ...extra,
  }
  return POST(new Request('http://localhost/api/retreat-registration', {
    method: 'POST',
    body: new URLSearchParams(fields),
  }))
}

describe('retreat invitations', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('NEXTAUTH_SECRET', 'test-only')
    mocks.viewer.mockResolvedValue({ error: 'Unauthorized', status: 401 })
    mocks.tx.retreat.findUnique.mockResolvedValue({
      opensOn: new Date('2020-01-01'), closesOn: new Date('2099-01-01'),
    })
    mocks.tx.retreatRegistration.createMany.mockResolvedValue({ count: 1 })
    mocks.sendEmail.mockResolvedValue({ status: 'sent' })
  })

  it.each<Record<string, string>>([
    { firstName: '  ' },
    { lastName: '' },
    { firstName: '', lastName: '', fullName: 'Test Attendee' },
    { firstName: 'A'.repeat(160) },
  ])('rejects invalid name fields %o before consuming a guest code or saving a registration', async names => {
    expect((await register({ email: 'guest@example.test', code: '123456', ...names })).status).toBe(400)
    expect(mocks.tx.retreatGuestCode.deleteMany).not.toHaveBeenCalled()
    mocks.viewer.mockResolvedValue({ user: { id: 'mine' }, isStudent: false, readOnly: false })
    expect((await register(names)).status).toBe(400)
    expect(mocks.tx.retreatRegistration.createMany).not.toHaveBeenCalled()
  })

  it('blocks submission while viewing as a student', async () => {
    mocks.viewer.mockResolvedValue({ user: { id: 'student' }, isStudent: true, isViewingAs: true, readOnly: true })
    expect((await register()).status).toBe(403)
    expect(mocks.tx.retreatRegistration.createMany).not.toHaveBeenCalled()
    expect(mocks.tx.retreatRegistration.updateMany).not.toHaveBeenCalled()
  })

  it('uses the authenticated account and ignores a submitted role or identity', async () => {
    mocks.viewer.mockResolvedValue({ user: { id: 'mine' }, isStudent: true, readOnly: false })
    expect((await register({ userId: 'other', attendeeRole: 'Servant' })).status).toBe(400)
    expect(mocks.tx.retreatRegistration.createMany).not.toHaveBeenCalled()
    mocks.viewer.mockResolvedValue({ user: { id: 'mine' }, isStudent: false, canManageRoster: true, readOnly: false })
    expect((await register({ userId: 'other', firstName: '  Test ', lastName: ' Van  Dyke ' })).status).toBe(200)
    expect(mocks.tx.retreatRegistration.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'mine', attendeeRole: 'Servant', fullName: 'Test Van Dyke' }),
    }))
  })

  it('consumes the emailed code only for the matching retreat and normalized address', async () => {
    const email = 'guest@example.test'
    expect(await sendGuestCode('spring', email, 'test')).toBe('sent')
    const message = mocks.sendEmail.mock.calls[0][0]
    const code = message.text.match(/\b\d{6}\b/)[0]
    const stored = mocks.tx.retreatGuestCode.upsert.mock.calls[0][0].create
    expect(stored.codeHash).not.toBe(code)
    mocks.tx.retreatGuestCode.deleteMany.mockImplementation(({ where }) => {
      const matches = where.codeHash === stored.codeHash && stored.expiresAt > where.expiresAt.gt
      if (matches) stored.codeHash = null
      return { count: matches ? 1 : 0 }
    })
    expect((await register({ email, code, retreatKey: 'other' })).status).toBe(400)
    expect((await register({ email: ' Guest@Example.Test ', code })).status).toBe(200)
    expect((await register({ email, code })).status).toBe(400)
    expect(mocks.tx.retreatRegistration.createMany).toHaveBeenCalledTimes(1)
    expect(mocks.tx.retreatRegistration.createMany.mock.calls[0][0].data.guestEmail).toBe(email)
  })

  it('requires sign-in if the verified address belongs to an account', async () => {
    mocks.tx.retreatGuestCode.deleteMany.mockResolvedValue({ count: 1 })
    mocks.tx.user.findUnique.mockResolvedValue({ id: 'student' })
    expect((await register({ email: 'student@example.test', code: '123456' })).status).toBe(409)
    expect(mocks.tx.retreatRegistration.createMany).not.toHaveBeenCalled()
  })
})
