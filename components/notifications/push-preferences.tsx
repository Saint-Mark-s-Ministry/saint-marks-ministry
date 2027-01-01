'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { pushNotificationCategories, type PushNotificationCategory } from '@/lib/push-notification-categories'
import { pushPreferencesUrl, usePushPreferences } from '@/lib/swr'

const categories = Object.keys(pushNotificationCategories) as PushNotificationCategory[]

export function PushPreferences({ userId, readOnly }: { userId: string; readOnly: boolean }) {
  const { data, error, mutate } = usePushPreferences(userId)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function setEnabled(category: PushNotificationCategory, enabled: boolean) {
    setSaving(true)
    setMessage('')
    try {
      const response = await fetch(pushPreferencesUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, enabled }),
      })
      if (!response.ok) throw new Error('Unable to save')
      await mutate(current => ({
        mutedCategories: enabled
          ? (current?.mutedCategories ?? []).filter(item => item !== category)
          : [...new Set([...(current?.mutedCategories ?? []), category])],
      }), { revalidate: false })
      setMessage('Preferences saved.')
    } catch {
      setMessage('Could not save your preferences. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card id="notifications" className="scroll-mt-24">
      <CardHeader>
        <CardTitle>Push notifications</CardTitle>
        <CardDescription>
          Choose which alerts appear on your devices. Updates are still available in the portal bell.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data ? (
          <fieldset aria-label="Push notification categories" disabled={readOnly || saving} className="divide-y">
            {categories.map(category => (
              <label key={category} className="flex min-h-11 items-center justify-between gap-4 py-2 text-sm">
                {pushNotificationCategories[category]}
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  checked={!data.mutedCategories.includes(category)}
                  onChange={event => void setEnabled(category, event.target.checked)}
                />
              </label>
            ))}
          </fieldset>
        ) : error ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm">Could not load notification preferences.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void mutate().catch(() => {})}>Try again</Button>
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">Loading notification preferences…</p>
        )}
        {message && <p role="status" className="mt-2 text-sm">{message}</p>}
      </CardContent>
    </Card>
  )
}
