import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { VisitationMapPlanner } from '@/components/visitation-map-planner'
const mocks = vi.hoisted(() => ({ hook: vi.fn() }))
vi.mock('@/components/visitation-street-map', () => ({
  default: () => <div role="region" aria-label="Street map" />,
}))
vi.mock('@/lib/swr', () => ({ useVisitationMap: mocks.hook }))
const children = Array.from({ length: 6 }, (_, i) => ({
  id: String(i),
  firstName: 'Synthetic' + i,
  lastName: 'Child',
  classId: 'class',
  className: 'Test class',
  homeAddress: i + 1 + ' Test St',
}))
beforeEach(() => {
  vi.clearAllMocks()
  mocks.hook.mockReturnValue({
    data: { viewerId: 'viewer', children },
    isLoading: false,
    isValidating: false,
    mutate: vi.fn(),
  })
})
afterEach(cleanup)
it('does not load addresses before opening and lets a viewer choose and reorder homes', async () => {
  render(<VisitationMapPlanner viewerId="viewer" />)
  expect(mocks.hook).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Plan visitation map' }))
  expect(screen.getByRole('button', { name: 'Open in Maps' })).toBeDisabled()
  const boxes = screen.getAllByRole('checkbox')
  fireEvent.click(boxes[0])
  fireEvent.click(boxes[1])
  const menu = screen.getByRole('button', { name: 'Open in Maps' })
  fireEvent.keyDown(menu, { key: 'Enter' })
  const link = screen.getByRole('menuitem', { name: 'Google Maps' })
  expect(new URL(link.getAttribute('href')!).searchParams.get('origin')).toBe('1 Test St')
  fireEvent.keyDown(link, { key: 'Escape' })
  const rows = screen.getAllByRole('listitem').slice(-2)
  rows.forEach((row, index) => {
    row.getBoundingClientRect = () => new DOMRect(0, index * 50, 300, 45)
  })
  const handle = screen.getByRole('button', { name: 'Reorder stop 2' })
  handle.focus()
  fireEvent.keyDown(handle, { code: 'Space', key: ' ' })
  await new Promise((resolve) => setTimeout(resolve, 10))
  fireEvent.keyDown(handle, { code: 'ArrowUp', key: 'ArrowUp' })
  fireEvent.keyDown(handle, { code: 'Space', key: ' ' })
  fireEvent.keyDown(menu, { key: 'Enter' })
  const reordered = screen.getByRole('menuitem', { name: 'Google Maps' })
  expect(new URL(reordered.getAttribute('href')!).searchParams.get('origin')).toBe('2 Test St')
  const apple = screen.getByRole('menuitem', { name: 'Apple Maps' })
  expect(new URL(apple.getAttribute('href')!).searchParams.get('source')).toBe('2 Test St')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  fireEvent.keyDown(apple, { key: 'Escape' })
  for (const box of boxes.slice(2, 5)) fireEvent.click(box)
  expect(boxes[5]).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Clear trip' }))
  expect(screen.getByRole('button', { name: 'Open in Maps' })).toBeDisabled()
})
it('hides cached private data during revalidation and on denial', () => {
  mocks.hook.mockReturnValue({ data: { viewerId: 'viewer', children }, isValidating: true })
  const { rerender } = render(<VisitationMapPlanner viewerId="viewer" />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan visitation map' }))
  expect(screen.queryByText('1 Test St')).not.toBeInTheDocument()
  mocks.hook.mockReturnValue({ data: { viewerId: 'viewer', children }, error: new Error('Forbidden') })
  rerender(<VisitationMapPlanner viewerId="viewer" />)
  expect(screen.getByRole('alert')).toBeInTheDocument()
  expect(screen.queryByText('1 Test St')).not.toBeInTheDocument()
})
