import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SWRConfig } from 'swr'
import { afterEach, expect, it, vi } from 'vitest'
import { ConfessionTracker } from '@/components/admin/confession-tracker'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'SERVANT_PREP' } } }),
}))

afterEach(() => vi.unstubAllGlobals())

it('lets a Prep servant work through multiple pending slips in the selected class', async () => {
  const startDate = '2026-09-11T00:00:00.000Z'
  const periodStart = '2026-11-01T00:00:00.000Z'
  const students = [
    { id: 'one', name: 'First Student', yearLevel: 'YEAR_1' },
    { id: 'two', name: 'Second Student', yearLevel: 'YEAR_1' },
    { id: 'three', name: 'Other Class Student', yearLevel: 'YEAR_2' },
  ]
  const slips = students.map(student => ({
    id: student.id,
    studentId: student.id,
    imageUrl: `https://example.test/${student.id}.pdf`,
    periodStart,
    createdAt: periodStart,
    reviewedAt: null as string | null,
  }))
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === '/api/academic-years') {
      return Response.json([{ id: 'year', isActive: true, name: '2026-2027', startDate, endDate: '2027-09-10' }])
    }
    if (url === '/api/enrollments?status=ACTIVE') {
      return Response.json(students.map(student => ({
        studentId: student.id, student, yearLevel: student.yearLevel,
        academicYearId: 'year', attendanceStartDate: null, enrolledAt: startDate,
      })))
    }
    if (url === '/api/slips?type=CONFESSION&academicYearId=year') {
      return Response.json({ slips, mentorForms: [{ studentId: 'one', url: 'https://example.test/mentor-form.pdf' }] })
    }
    const match = url.match(/^\/api\/slips\/([^/]+)\/review$/)
    const slip = slips.find(item => item.id === match?.[1])
    if (options?.method === 'POST' && slip) {
      expect(options.body).toBe(JSON.stringify({ imageUrl: slip.imageUrl }))
      slip.reviewedAt = periodStart
      return Response.json({ reviewed: true })
    }
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <ConfessionTracker canEdit />
    </SWRConfig>
  )
  fireEvent.click(await screen.findByRole('button', { name: /Awaiting verification\s*3/ }))
  fireEvent.change(screen.getByRole('combobox', { name: 'Servants Prep class' }), { target: { value: 'YEAR_1' } })

  expect(screen.getByRole('link', { name: 'View mentor form for First Student' })).toHaveAttribute('href', 'https://example.test/mentor-form.pdf')
  expect(screen.queryByLabelText('Upload Sep–Oct 2026 slip for First Student')).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /Verify Nov–Dec 2026 slip for/ })).toHaveLength(2)
  expect(screen.queryByText('Other Class Student')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /View Nov–Dec 2026 slip for First Student/ })).toHaveAttribute('href', slips[0].imageUrl)

  fireEvent.click(screen.getByRole('button', { name: /Verify Nov–Dec 2026 slip for First Student/ }))
  await waitFor(() => expect(screen.queryByText('First Student')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: /Verify Nov–Dec 2026 slip for Second Student/ })).toBeEnabled()
})
