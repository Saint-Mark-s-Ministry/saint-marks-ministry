import type { Metadata } from 'next'
import { ArrowUpRight } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ds/page-header'
import { Panel } from '@/components/ds/panel'
import { prisma } from '@/lib/prisma'
import { getRetreatRoster } from '@/lib/retreat-roster'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { retreatFlyerPath } from '@/lib/retreat-registration'
import { retreatCalendarDay, retreatRegistrationStatus, retreatVisibility } from '@/lib/retreat-schedule'
import { formatDateUTC } from '@/lib/utils'
import { RetreatRoster } from './retreat-roster'
import { CopyRegistrationLink } from './copy-registration-link'
import { RetreatSignup } from './retreat-signup'
import { RetreatScheduleForm } from './retreat-schedule-form'

export const metadata: Metadata = {
  title: 'Retreat registration | Servants Prep',
  description: 'Register for the Servants Prep Retreat.',
}

const statusLabel = {
  unscheduled: 'Unscheduled',
  upcoming: 'Registration scheduled',
  open: 'Registration open',
  closed: 'Registration closed',
}

export default async function RetreatPage({ searchParams }: { searchParams: Promise<{ retreat?: string | string[] }> }) {
  const viewer = await getRetreatViewer()
  if ('error' in viewer) {
    if (viewer.status === 401) redirect('/login')
    if (viewer.error === 'Password change required') redirect('/change-password')
    redirect('/dashboard')
  }
  const { isStudent, canManageRoster, readOnly } = viewer
  if (!canManageRoster && !isStudent) redirect('/dashboard')
  const today = retreatCalendarDay()
  const { retreat: selectedKey } = await searchParams
  const retreats = await prisma.retreat.findMany({
    where: retreatVisibility(viewer, today),
    omit: { flyerPhoto: true, flyerContentType: true },
    orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
  })
  if (!canManageRoster && retreats.length === 0) redirect('/dashboard/student')

  const retreat = retreats.find(event => event.id === selectedKey)
    ?? retreats.find(event => retreatRegistrationStatus(event, today) === 'open')
    ?? retreats.find(event => event.startsOn && event.startsOn >= today)
    ?? retreats.at(-1)
  const retreatKey = retreat?.id
  const flyerUrl = retreat?.flyerUpdatedAt ? retreatFlyerPath(retreat.id, retreat.flyerUpdatedAt) : null
  const status = retreat ? retreatRegistrationStatus(retreat, today) : 'unscheduled'
  const attendees = canManageRoster && retreatKey ? await getRetreatRoster(retreatKey) : []

  return (
    <div className={`content-reveal mx-auto flex w-full min-w-0 flex-col gap-5 ${canManageRoster ? 'max-w-screen-2xl' : 'max-w-3xl'}`}>
      <PageHeader title="Servants Prep Retreats" />
      {canManageRoster && !readOnly && (
        <Panel bodyClassName="p-4">
          <details open={retreats.length === 0}>
            <summary className="w-fit cursor-pointer text-sm font-semibold text-ink">Schedule a retreat</summary>
            <div className="mt-4 max-w-3xl"><RetreatScheduleForm /></div>
          </details>
        </Panel>
      )}
      {retreats.length > 1 && (
        <nav aria-label="Retreats" className="flex flex-wrap gap-2">
          {retreats.map(event => (
            <Link
              key={event.id}
              href={{ pathname: '/dashboard/retreat', query: { retreat: event.id } }}
              aria-current={event.id === retreatKey ? 'page' : undefined}
              className="rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink hover:bg-hover aria-[current=page]:border-brand aria-[current=page]:font-semibold"
            >
              {event.title}{event.startsOn && ` · ${formatDateUTC(event.startsOn, { weekday: undefined })}`}
            </Link>
          ))}
        </nav>
      )}
      {retreat && (
        <Panel
          title={retreat.title}
          description={statusLabel[status]}
          actions={flyerUrl && (
            <a
              href={flyerUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View flyer for ${retreat.title} (opens in a new tab)`}
              className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
            >
              View flyer
              <ArrowUpRight className="size-4" aria-hidden />
            </a>
          )}
          bodyClassName="flex flex-col gap-3 p-4"
        >
          {retreat.startsOn && retreat.endsOn && (
            <p className="text-sm text-ink-2">
              {formatDateUTC(retreat.startsOn)}
              {retreat.startsOn.getTime() !== retreat.endsOn.getTime() && ` – ${formatDateUTC(retreat.endsOn)}`}
              {retreat.location && ` · ${retreat.location}`}
            </p>
          )}
          {retreat.opensOn && retreat.closesOn && (
            <p className="text-sm text-ink-2">
              Registration dates {formatDateUTC(retreat.opensOn)} – {formatDateUTC(retreat.closesOn)} (Eastern time)
            </p>
          )}
          {canManageRoster && !readOnly && (
            <CopyRegistrationLink retreatKey={retreat.id} />
          )}
          {canManageRoster && !readOnly && (
            <details>
              <summary className="mb-3 w-fit cursor-pointer text-sm text-accent-ink">Edit schedule</summary>
              <div className="max-w-3xl"><RetreatScheduleForm key={retreat.id} retreat={retreat} /></div>
            </details>
          )}
        </Panel>
      )}
      {!retreat && <Panel bodyClassName="p-4"><p className="text-sm text-ink-2">No retreats are scheduled.</p></Panel>}
      {retreat && (isStudent || !readOnly) && (
        <Panel title={canManageRoster ? 'My registration' : 'Your registration'} bodyClassName="max-w-3xl p-4 sm:p-5">
          <RetreatSignup key={retreat.id} retreat={retreat} viewer={viewer} today={today} />
        </Panel>
      )}
      {canManageRoster && retreat && (
        <RetreatRoster
          key={retreat.id}
          retreatKey={retreat.id}
          readOnly={readOnly}
          attendees={attendees}
        />
      )}
    </div>
  )
}
