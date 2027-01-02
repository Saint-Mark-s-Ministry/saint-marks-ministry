'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RETREAT_REGISTRATION_API } from '@/lib/retreat-registration'

export function GuestFields({ retreatKey }: { retreatKey: string }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function sendCode() {
    setPending(true)
    setError('')
    try {
      const result = await fetch(`${RETREAT_REGISTRATION_API}/guest-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, retreatKey }),
      })
      const body = await result.json()
      if (!result.ok) throw new Error(body.error)
      setSent(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not send the code.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Email
        <Input
          name="email"
          autoComplete="email"
          type="email"
          maxLength={254}
          required
          value={email}
          readOnly={pending}
          onChange={event => {
            setEmail(event.target.value)
            setSent(false)
            setError('')
          }}
        />
      </label>
      <Button type="button" variant="outline" className="w-fit" disabled={pending || !email.trim()} onClick={sendCode}>
        {pending ? 'Sending…' : sent ? 'Resend code' : 'Email me a code'}
      </Button>
      {sent && <p role="status" className="text-sm text-ink-2">Check your email for a code. It expires in 10 minutes.</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
        Six-digit code
        <Input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
      </label>
    </div>
  )
}
