'use client'

import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { retreatInvitePath } from '@/lib/retreat-registration'

export function CopyRegistrationLink({ retreatKey }: { retreatKey: string }) {
  async function copy() {
    const url = new URL(retreatInvitePath(retreatKey), window.location.origin).href
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Registration link copied')
    } catch {
      window.prompt('Copy registration link', url)
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={copy}>
      <Copy aria-hidden /> Copy registration link
    </Button>
  )
}
