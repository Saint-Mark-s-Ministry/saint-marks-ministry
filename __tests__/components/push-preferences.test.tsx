import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SWRConfig } from 'swr'
import { PushPreferences } from '@/components/notifications/push-preferences'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('shows saved preferences and changes only the selected topic after a successful save', async () => {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
    return init?.method === 'PATCH'
      ? Response.json({ category: 'attendance', enabled: false })
      : Response.json({ mutedCategories: ['conduct'] })
  })
  vi.stubGlobal('fetch', fetcher)
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <PushPreferences userId="mentor" readOnly={false} />
    </SWRConfig>,
  )
  const attendance = await screen.findByRole('checkbox', { name: 'Servants Prep attendance summaries' })
  const conduct = screen.getByRole('checkbox', { name: 'Servants Prep conduct removals' })
  const announcements = screen.getByRole('checkbox', { name: 'General announcements' })
  expect(attendance).toBeChecked()
  expect(conduct).not.toBeChecked()

  fireEvent.click(attendance)
  await waitFor(() => expect(attendance).not.toBeChecked())
  expect(screen.getByText('Preferences saved.')).toBeInTheDocument()
  expect(announcements).toBeChecked()
  expect(fetcher).toHaveBeenCalledWith('/api/notifications/preferences', expect.objectContaining({
    method: 'PATCH',
    body: JSON.stringify({ category: 'attendance', enabled: false }),
  }))
})
