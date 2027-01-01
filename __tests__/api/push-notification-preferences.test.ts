import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), findMany: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn() }))
vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.auth }))
vi.mock('@/lib/prisma', () => ({ prisma: { mutedPushCategory: mocks } }))

import { GET, PATCH } from '@/app/api/notifications/preferences/route'

const save = (body: object) => PATCH(new Request('http://localhost/api/notifications/preferences', {
  method: 'PATCH', body: JSON.stringify(body),
}))

describe('Push notification preferences', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.auth.mockResolvedValue({ id: 'current-user' })
  })

  it('reads saved mutes for the signed-in user', async () => {
    mocks.findMany.mockResolvedValue([{ category: 'attendance' }])
    expect(await (await GET()).json()).toEqual({ mutedCategories: ['attendance'] })
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { userId: 'current-user' }, select: { category: true },
    })
  })

  it('mutes and unmutes only the selected topic for the signed-in user', async () => {
    const preference = { userId: 'current-user', category: 'attendance' }
    expect((await save({ category: 'attendance', enabled: false, userId: 'someone-else' })).status).toBe(200)
    expect(mocks.createMany).toHaveBeenCalledWith({ data: [preference], skipDuplicates: true })
    expect((await save({ category: 'attendance', enabled: true })).status).toBe(200)
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: preference })
  })

  it('rejects unsupported values and unauthenticated writes', async () => {
    expect((await save({ category: '__proto__', enabled: false })).status).toBe(400)
    expect((await save({ category: 'attendance', enabled: 'false' })).status).toBe(400)
    mocks.auth.mockRejectedValue(new Error('Unauthorized'))
    expect((await save({ category: 'attendance', enabled: false })).status).toBe(401)
    expect(mocks.createMany).not.toHaveBeenCalled()
    expect(mocks.deleteMany).not.toHaveBeenCalled()
  })
})
