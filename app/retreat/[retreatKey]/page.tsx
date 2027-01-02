import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PublicFrame } from '@/components/ds/public-frame'
import { prisma } from '@/lib/prisma'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { retreatFlyerPath, retreatReturnPath } from '@/lib/retreat-registration'
import { retreatCalendarDay, retreatRegistrationStatus } from '@/lib/retreat-schedule'
import { formatDateUTC } from '@/lib/utils'
import { RetreatSignup } from '@/app/dashboard/retreat/retreat-signup'

export const metadata: Metadata = {
  title: 'Servants Prep retreat registration',
  robots: { index: false, follow: false },
}

export default async function RetreatInvitation({ params }: { params: Promise<{ retreatKey: string }> }) {
  const { retreatKey } = await params
  const login = `/login?retreat=${encodeURIComponent(retreatKey)}`
  const viewer = await getRetreatViewer()
  if ('error' in viewer && viewer.status !== 401) {
    if (viewer.error === 'Password change required') redirect(`/change-password?retreat=${encodeURIComponent(retreatKey)}`)
    return <PublicFrame title="Registration unavailable"><Link href="/login">Sign in again</Link></PublicFrame>
  }
  const account = 'error' in viewer ? null : viewer
  const today = retreatCalendarDay()
  const retreat = retreatReturnPath(retreatKey) && await prisma.retreat.findUnique({
    where: { id: retreatKey },
    omit: { flyerPhoto: true, flyerContentType: true },
  })
  if (!retreat || !retreat.startsOn || !retreat.endsOn || !retreat.opensOn || !retreat.closesOn) {
    return <PublicFrame title="Registration unavailable"><p>This retreat is unavailable.</p></PublicFrame>
  }
  const status = retreatRegistrationStatus(retreat, today)
  return (
    <PublicFrame title={retreat.title} width="xl" description={
      <>
        {formatDateUTC(retreat.startsOn)}
        {retreat.startsOn.getTime() !== retreat.endsOn.getTime() && ` – ${formatDateUTC(retreat.endsOn)}`}
        {retreat.location && ` · ${retreat.location}`}
      </>
    }>
      {account && retreat.flyerUpdatedAt && status === 'open' && (
        <a href={retreatFlyerPath(retreat.id, retreat.flyerUpdatedAt)} target="_blank" rel="noopener noreferrer"
          className="text-sm text-accent-ink hover:underline">View flyer</a>
      )}
      {status === 'open' && (
        <p className="text-sm text-ink-2">Registration closes {formatDateUTC(retreat.closesOn)} (Eastern time).</p>
      )}
      {account ? (
        <RetreatSignup retreat={retreat} viewer={account} today={today} />
      ) : status === 'open' ? (
        <>
          <Link href={login} className="rounded-md bg-brand px-4 py-2.5 text-center text-sm font-medium text-white">
            Sign in to register
          </Link>
          <details className="border-t border-line pt-4">
            <summary className="cursor-pointer text-sm font-medium text-accent-ink">Continue as a guest</summary>
            <p className="my-3 text-sm text-ink-2">For servants without a portal account. Students must sign in.</p>
            <RetreatSignup retreat={retreat} viewer={null} today={today} />
          </details>
        </>
      ) : (
        <p className="text-sm text-ink-2">
          {status === 'upcoming' ? `Registration opens ${formatDateUTC(retreat.opensOn)}.` : 'Registration is closed.'}
        </p>
      )}
    </PublicFrame>
  )
}
