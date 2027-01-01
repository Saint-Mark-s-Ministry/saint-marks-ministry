import type { Metadata } from 'next'
import { ArrowUpRight, CheckCircle2, Download } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ds/page-header'
import { Panel } from '@/components/ds/panel'
import { Input } from '@/components/ui/input'
import { prisma } from '@/lib/prisma'
import { getRetreatRoster } from '@/lib/retreat-roster'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import {
  blankSlipDownloadUrl, retreatFlyerPath, retreatSlipPath, RETREAT_REGISTRATION_API,
  RETREAT_SIZES, RETREAT_SLIP_TYPES,
} from '@/lib/retreat-registration'
import { canAddRetreatSlip, retreatCalendarDay, retreatRegistrationStatus, retreatVisibility } from '@/lib/retreat-schedule'
import { formatDateUTC } from '@/lib/utils'
import { RetreatRoster } from './retreat-roster'
import { RetreatForm } from './retreat-form'
import { RetreatScheduleForm } from './retreat-schedule-form'

export const metadata: Metadata = {
  title: 'Retreat registration | Servants Prep',
  description: 'Register for the Servants Prep Retreat.',
}

const fieldClassName = 'flex min-w-0 flex-col gap-1.5 text-sm font-medium text-ink'
const selectClassName = 'h-10 rounded-md border border-line bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent-ink'

function SizeField({ name, label, value }: { name: string; label: string; value?: string | null }) {
  return (
    <label className={fieldClassName}>
      {label}
      <select name={name} className={selectClassName} defaultValue={value ?? ''} required>
        <option value="" disabled>Choose a size</option>
        {RETREAT_SIZES.map(size => <option key={size}>{size}</option>)}
      </select>
    </label>
  )
}

const statusLabel = {
  unscheduled: 'Unscheduled',
  upcoming: 'Registration scheduled',
  open: 'Registration open',
  closed: 'Registration closed',
}

function PermissionSlipField({ blankSlipUrl }: { blankSlipUrl: string | null }) {
  const downloadUrl = blankSlipUrl && blankSlipDownloadUrl(blankSlipUrl)
  return (
    <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
      {downloadUrl && (
        <a
          href={downloadUrl}
          download
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline"
        >
          <Download aria-hidden className="size-4" />
          Download blank permission slip
        </a>
      )}
      <label className={fieldClassName}>
        Upload your signed permission slip (required)
        <Input type="file" name="permissionSlip" accept={RETREAT_SLIP_TYPES.join(',')} required />
        <span className="text-xs font-normal text-ink-3">PDF, JPG, or PNG up to 4 MB.</span>
      </label>
    </div>
  )
}

export default async function RetreatPage({ searchParams }: { searchParams: Promise<{ retreat?: string | string[] }> }) {
  const viewer = await getRetreatViewer()
  if ('error' in viewer) {
    if (viewer.status === 401) redirect('/login')
    if (viewer.error === 'Password change required') redirect('/change-password')
    redirect('/dashboard')
  }
  const { user, canManageRoster, canRegister, readOnly } = viewer
  const today = retreatCalendarDay()
  const { retreat: selectedKey } = await searchParams
  const retreats = await prisma.retreat.findMany({
    where: retreatVisibility(viewer, today),
    omit: { flyerPhoto: true, flyerContentType: true },
    orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
  })
  if (canRegister && retreats.length === 0) redirect('/dashboard/student')

  const retreat = retreats.find(event => event.id === selectedKey)
    ?? retreats.find(event => retreatRegistrationStatus(event, today) === 'open')
    ?? retreats.find(event => event.startsOn && event.startsOn >= today)
    ?? retreats.at(-1)
  const retreatKey = retreat?.id
  const flyerUrl = retreat?.flyerUpdatedAt ? retreatFlyerPath(retreat.id, retreat.flyerUpdatedAt) : null
  const status = retreat ? retreatRegistrationStatus(retreat, today) : 'unscheduled'
  const [registration, profile, attendees] = await Promise.all([
    canRegister && retreatKey ? prisma.retreatRegistration.findUnique({
        where: { retreatKey_userId: { retreatKey, userId: user.id } },
        select: { fullName: true, phone: true, shirtSize: true, crewneckSize: true, permissionSlipContentType: true },
      }) : null,
    canRegister && retreatKey && status === 'open' ? prisma.user.findUnique({ where: { id: user.id }, select: { phone: true } }) : null,
    canManageRoster && retreatKey
      ? getRetreatRoster(retreatKey)
      : [],
  ])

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
            <details>
              <summary className="mb-3 w-fit cursor-pointer text-sm text-accent-ink">Edit schedule</summary>
              <div className="max-w-3xl"><RetreatScheduleForm key={retreat.id} retreat={retreat} /></div>
            </details>
          )}
        </Panel>
      )}
      {!retreat && <Panel bodyClassName="p-4"><p className="text-sm text-ink-2">No retreats are scheduled.</p></Panel>}
      {canRegister && retreat && <Panel title="Your registration" bodyClassName="flex flex-col gap-4 p-4 sm:p-5">
        <p className="text-sm text-ink-2">To attend, submit your Servants Prep application and upload a signed permission slip.</p>
        {registration?.permissionSlipContentType ? (
          <div className="flex flex-col gap-3">
            <div role="status" className="flex items-center gap-2 rounded-md bg-good-tint p-3 text-sm font-medium text-good">
              <CheckCircle2 className="size-5 shrink-0" aria-hidden />
              You’re registered for the retreat.
            </div>
            <a href={retreatSlipPath(retreat.id, user.id)} className="w-fit text-sm text-accent-ink underline">Download your permission slip</a>
          </div>
        ) : readOnly ? (
          <p className="text-sm text-ink-3">Registration is unavailable in View as mode.</p>
        ) : status !== 'open' ? (
          registration?.fullName ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-ink-2">Your signup is saved. Your permission slip is pending.</p>
              {status === 'closed' && canAddRetreatSlip(retreat, today) && (
                <RetreatForm key={retreat.id} action={RETREAT_REGISTRATION_API} label="Save permission slip">
                  <input type="hidden" name="retreatKey" value={retreat.id} />
                  <PermissionSlipField blankSlipUrl={retreat.blankSlipUrl} />
                </RetreatForm>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-2">{status === 'upcoming' ? 'You can sign up when registration opens.' : 'Registration is closed.'}</p>
          )
        ) : (
          <>
            {registration && <p className="text-sm text-ink-2">{registration.fullName
              ? 'Your signup is saved. Upload your signed permission slip to complete registration.'
              : 'Complete the remaining details for your existing signup.'}</p>}
            <RetreatForm key={retreat.id} action={RETREAT_REGISTRATION_API} label={registration?.fullName ? 'Update registration' : 'Register for the retreat'}>
              <input type="hidden" name="retreatKey" value={retreat.id} />
              <label className={fieldClassName}>
                Full name
                <Input name="fullName" autoComplete="name" defaultValue={registration?.fullName || user.name || ''} maxLength={160} required />
              </label>
              <label className={fieldClassName}>
                Phone number
                <Input name="phone" type="tel" autoComplete="tel" defaultValue={registration?.phone || profile?.phone || ''} maxLength={40} required />
              </label>
              <PermissionSlipField blankSlipUrl={retreat.blankSlipUrl} />
              <SizeField name="shirtSize" label="Shirt size" value={registration?.shirtSize} />
              <SizeField name="crewneckSize" label="Sweater/crewneck size" value={registration?.crewneckSize} />
            </RetreatForm>
          </>
        )}
      </Panel>}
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
