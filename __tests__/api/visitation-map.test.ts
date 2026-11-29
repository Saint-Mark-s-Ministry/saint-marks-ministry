import { beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ auth: vi.fn(), context: vi.fn(), children: vi.fn() }))
vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.auth }))
vi.mock('@/lib/authorization', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/authorization')>(), getAuthorizationContext: mocks.context }))
vi.mock('@/lib/prisma', () => ({ prisma: { sundaySchoolChild: { findMany: mocks.children } } }))
import { GET } from '@/app/api/sunday-school/children/visitation-map/route'
beforeEach(() => {
 vi.clearAllMocks()
 mocks.auth.mockResolvedValue({ id: 'viewer', role: 'SUPER_ADMIN' })
 mocks.context.mockResolvedValue({ disabled: false, sundaySchoolYearId: 'year', sundaySchoolClassScope: { kind: 'ids', ids: new Set(['allowed']) } })
 mocks.children.mockResolvedValue([{ id: 'child', firstName: 'Synthetic', lastName: 'Child', class: { id: 'allowed', name: 'Test class' }, family: { homeAddress: '1 Test St' }, familyDetailsOverrides: {} }])
})
it('uses current database scope, restricts active children/year, and returns only minimal address data', async () => {
 const response = await GET()
 expect(response.status).toBe(200)
 expect(response.headers.get('Cache-Control')).toBe('private, no-store')
 expect(mocks.context).toHaveBeenCalledWith('viewer')
 expect(mocks.children.mock.calls[0][0].where).toEqual({ isActive: true, class: { isActive: true, id: { in: ['allowed'] }, sundaySchoolYearId: 'year' } })
 expect(await response.json()).toEqual({ viewerId: 'viewer', children: [{ id: 'child', firstName: 'Synthetic', lastName: 'Child', classId: 'allowed', className: 'Test class', homeAddress: '1 Test St' }] })
 const select = mocks.children.mock.calls[0][0].select
 expect(select.family).toEqual({ select: { homeAddress: true } })
 expect(select.notes).toBeUndefined()
})
it.each([{ disabled: true, sundaySchoolClassScope: { kind: 'all' } }, { disabled: false, sundaySchoolClassScope: { kind: 'none' } }])('denies disabled or unassigned viewers regardless of JWT role', async context => {
 mocks.context.mockResolvedValue(context)
 expect((await GET()).status).toBe(403)
 expect(mocks.children).not.toHaveBeenCalled()
})
it('honors child-specific address overrides including an explicitly cleared address', async () => {
 const child = { id: 'child', firstName: 'Test', lastName: 'Child', class: { id: 'allowed', name: 'Class' }, family: { homeAddress: '1 Test St' } }
 mocks.children.mockResolvedValue([{ ...child, familyDetailsOverrides: { homeAddress: '2 Test St' } }, { ...child, id: 'clear', familyDetailsOverrides: { homeAddress: null } }])
 const body = await (await GET()).json()
 expect(body.children.map((child: { homeAddress: string | null }) => child.homeAddress)).toEqual(['2 Test St', null])
})
it('limits administrative all-scope results to the current year', async () => {
 mocks.context.mockResolvedValue({ disabled: false, sundaySchoolYearId: 'year', sundaySchoolClassScope: { kind: 'all' } })
 await GET()
 expect(mocks.children.mock.calls[0][0].where.class).toEqual({ isActive: true, sundaySchoolYearId: 'year' })
})

it('denies unauthenticated requests before querying ministry data', async () => {
 mocks.auth.mockRejectedValue(new Error('Unauthorized'))
 expect((await GET()).status).toBe(401)
 expect(mocks.children).not.toHaveBeenCalled()
})
it('uses active academic year fallback for administrators without an open ministry year', async () => {
 mocks.context.mockResolvedValue({ disabled: false, sundaySchoolYearId: null, sundaySchoolClassScope: { kind: 'all' } })
 await GET()
 expect(mocks.children.mock.calls[0][0].where.class).toEqual({ isActive: true, academicYear: { isActive: true } })
})
