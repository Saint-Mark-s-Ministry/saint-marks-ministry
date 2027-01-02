'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { wazeVisitationUrl } from '@/lib/visitation-map'

interface StopNavigationProps {
  stops: { address: string; location: string; pinned: boolean }[]
  onClose: () => void
}

export function VisitationStopNavigation({ stops, onClose }: StopNavigationProps) {
  const [index, setIndex] = useState(0)
  const stop = stops[index]
  if (!stop) return null

  const share = async () => {
    try {
      await navigator.share({ text: stop.location })
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'AbortError') return
      toast.error('Sharing is unavailable. Copy the location and paste it into your navigation app.')
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(stop.location)
      toast.success('Location copied. Paste it into your navigation app.')
    } catch {
      toast.error('Select and copy the location shown above.')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Waze & other apps</DialogTitle>
          <DialogDescription>
            Choose one stop at a time. Share it only with your navigation app.
          </DialogDescription>
        </DialogHeader>
        <label className="grid gap-2 text-sm font-medium">
          Stop
          <select
            className="min-h-11 w-full min-w-0 rounded-md border border-line bg-surface p-2"
            value={index}
            onChange={(event) => setIndex(Number(event.target.value))}
          >
            {stops.map((item, i) => (
              <option key={item.address} value={i}>
                {i + 1}. {item.address}
              </option>
            ))}
          </select>
        </label>
        <p className="select-all wrap-anywhere text-sm text-ink-3">{stop.location}</p>
        <div className="grid gap-2">
          <Button asChild>
            <a
              href={wazeVisitationUrl(stop.location, stop.pinned)}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            >
              Open in Waze
            </a>
          </Button>
          {/Android/i.test(navigator.userAgent) && (
            <Button variant="outline" asChild>
              <a href={'geo:0,0?q=' + encodeURIComponent(stop.location)} referrerPolicy="no-referrer">
                Open in a navigation app
              </a>
            </Button>
          )}
          {typeof navigator.share === 'function' && (
            <Button variant="outline" onClick={share}>
              Share to another app
            </Button>
          )}
          <Button variant="outline" onClick={copy}>
            Copy location
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
