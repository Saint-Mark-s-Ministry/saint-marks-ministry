import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Page from '@/app/dashboard/servants/homework/page'
const { mutate, error } = vi.hoisted(() => ({ mutate: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error, success: vi.fn() } }))
vi.mock('@/hooks/useSundaySchoolGuard', () => ({ useSundaySchoolGuard: () => ({ session: { user: {} }, status: 'authenticated' }) }))
vi.mock('@/lib/sunday-school-viewing', () => ({ useViewingClassId: () => ['class', vi.fn()] }))
vi.mock('@/components/student-history-provider', () => ({ StudentName: ({ name }: { name: string }) => <span>{name}</span> }))
vi.mock('@/components/sunday-school-hub-tabs', () => ({ LessonsHubTabs: () => null }))
vi.mock('@/lib/swr', () => ({ useSundaySchoolHomework: () => ({ mutate, isLoading: false, data: fixture }) }))
const fixture = { eligible: true, classes: [{ id: 'class', name: 'Test class', canEdit: true }], roster: [{ id: 'one', firstName: 'Zoe', lastName: 'Adams' }, { id: 'two', firstName: 'Amy', lastName: 'Brown' }], weeks: [{ weeklyLessonId: 'week', class: { id: 'class' }, assignedDate: '2026-11-01', dueDate: '2026-11-08', homework: { id: 'hw', title: 'Synthetic homework', resources: [], completions: [], summary: { completed: 0, notCompleted: 0, notRecorded: 2 } } }] }
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) })) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('autosaves only the clicked child and supports first-name ordering', async () => {
 render(<Page />)
 fireEvent.change(screen.getByLabelText('Sort names'), { target: { value: 'firstName' } })
 fireEvent.click(screen.getAllByRole('button', { name: 'Completed' })[0])
 await waitFor(() => expect(mutate).toHaveBeenCalled())
 expect(fetch).toHaveBeenCalledWith('/api/sunday-school/homework/hw/completions', expect.objectContaining({ body: JSON.stringify({ records: [{ childId: 'two', status: 'COMPLETED' }] }) }))
 expect(screen.queryByRole('button', { name: 'Save completion' })).not.toBeInTheDocument()
 expect(screen.getAllByRole('img', { name: /Nov 8, 2026: Not recorded/ }).length).toBe(2)
})
it('keeps the mark unchanged and reports a failed save', async () => {
 vi.mocked(fetch).mockResolvedValue({ ok: false, json: async () => ({ error: 'Save rejected' }) } as Response)
 render(<Page />)
 fireEvent.click(screen.getAllByRole('button', { name: 'Completed' })[0])
 await waitFor(() => expect(error).toHaveBeenCalledWith('Save rejected'))
 expect(mutate).not.toHaveBeenCalled()
})
