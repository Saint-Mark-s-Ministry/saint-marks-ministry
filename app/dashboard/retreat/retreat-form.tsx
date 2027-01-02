'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { RETREAT_FLYER_MAX_BYTES, RETREAT_SLIP_MAX_BYTES } from '@/lib/retreat-registration'

export function RetreatForm({ action, label, children, guest = false, preview = false }: {
  action: string
  label: string
  children: React.ReactNode
  guest?: boolean
  preview?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaved(false)
    const form = event.currentTarget
    const body = new FormData(form)
    const slip = body.get('permissionSlip')
    if (slip instanceof File && slip.size > RETREAT_SLIP_MAX_BYTES) {
      setError('Choose a permission slip up to 4 MB.')
      return
    }
    const flyer = body.get('flyerPhoto')
    if (flyer instanceof File && flyer.size > RETREAT_FLYER_MAX_BYTES) {
      setError('Choose a flyer photo up to 4 MB.')
      return
    }

    setPending(true)
    try {
      const response = await fetch(action, { method: 'POST', body })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'Unable to save. Please try again.')
      }
      const flyerInput = form.elements.namedItem('flyerPhoto')
      if (flyerInput instanceof HTMLInputElement) flyerInput.value = ''
      setSaved(true)
      if (!guest) router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to save. Please try again.')
    } finally {
      setPending(false)
    }
  }

  if (preview) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-2">View as preview. You can try the fields, but changes can’t be submitted or saved.</p>
        <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">{children}</fieldset>
        <Button type="button" disabled className="w-fit">{label}</Button>
      </div>
    )
  }

  if (guest && saved) return <p role="status" className="text-sm text-good">You’re registered for the retreat.</p>

  return (
    <form action={action} method="post" encType="multipart/form-data" onSubmit={submit} className="flex flex-col gap-4">
      <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2">
        {children}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : label}</Button>
        {saved && <p role="status" className="text-sm text-good">Saved.</p>}
      </div>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </form>
  )
}
