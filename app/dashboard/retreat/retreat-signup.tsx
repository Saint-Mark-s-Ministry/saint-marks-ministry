import type { Retreat } from '@prisma/client'
import { CheckCircle2, Download } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { prisma } from '@/lib/prisma'
import type { getRetreatViewer } from '@/lib/retreat-registration-access'
import {
  blankSlipDownloadUrl, retreatSlipPath, RETREAT_REGISTRATION_API, RETREAT_SIZES, RETREAT_SLIP_TYPES,
} from '@/lib/retreat-registration'
import { canAddRetreatSlip, retreatRegistrationStatus } from '@/lib/retreat-schedule'
import { GuestFields } from './guest-fields'
import { RetreatForm } from './retreat-form'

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

type Viewer = Exclude<Awaited<ReturnType<typeof getRetreatViewer>>, { error: string }>

export async function RetreatSignup({ retreat, viewer, today }: {
  retreat: Pick<Retreat, 'id' | 'blankSlipUrl' | 'startsOn' | 'opensOn' | 'closesOn'>
  viewer: Viewer | null
  today: Date
}) {
  const status = retreatRegistrationStatus(retreat, today)
  const isStudent = viewer?.isStudent
  const readOnly = viewer?.readOnly
  const preview = Boolean(isStudent && viewer?.isViewingAs)
  const registration = viewer ? await prisma.retreatRegistration.findUnique({
    where: { retreatKey_userId: { retreatKey: retreat.id, userId: viewer.user.id } },
    select: { fullName: true, phone: true, shirtSize: true, crewneckSize: true, permissionSlipContentType: true },
  }) : null
  const [firstName, ...lastName] = (registration?.fullName || viewer?.user.name || '').trim().split(/\s+/)
  const registered = registration && (!isStudent || registration.permissionSlipContentType)

  return (
    <div className="flex flex-col gap-4">
      {isStudent && <p className="text-sm text-ink-2">To attend, submit your Servants Prep application and upload a signed permission slip.</p>}
      {registered && (
        <div className="flex flex-col gap-3">
          <div role="status" className="flex items-center gap-2 rounded-md bg-good-tint p-3 text-sm font-medium text-good">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden />
            You’re registered for the retreat.
          </div>
          {registration.permissionSlipContentType && viewer && (
            <a href={retreatSlipPath(retreat.id, viewer.user.id)} className="w-fit text-sm text-accent-ink underline">
              Download your permission slip
            </a>
          )}
        </div>
      )}
      {registered && !(preview && status === 'open') ? null : readOnly && !preview ? (
        <p className="text-sm text-ink-3">Registration is unavailable in read-only mode.</p>
      ) : status !== 'open' ? (
        isStudent && registration?.fullName ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink-2">Your signup is saved. Your permission slip is pending.</p>
            {status === 'closed' && canAddRetreatSlip(retreat, today) && (
              <RetreatForm key={retreat.id} action={RETREAT_REGISTRATION_API} label="Save permission slip" preview={preview}>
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
          {registration && !registered && <p className="text-sm text-ink-2">{registration.fullName
            ? 'Your signup is saved. Upload your signed permission slip to complete registration.'
            : 'Complete the remaining details for your existing signup.'}</p>}
          <RetreatForm
            key={retreat.id}
            action={RETREAT_REGISTRATION_API}
            guest={!viewer}
            preview={preview}
            label={registration?.fullName && !registered ? 'Update registration' : 'Register for the retreat'}
          >
            <input type="hidden" name="retreatKey" value={retreat.id} />
            {viewer ? (
              <p className="break-words text-sm text-ink-2 sm:col-span-2">{viewer.user.email}</p>
            ) : <GuestFields retreatKey={retreat.id} />}
            <label className={fieldClassName}>
              First name
              <Input name="firstName" autoComplete="given-name" defaultValue={firstName} maxLength={160} required />
            </label>
            <label className={fieldClassName}>
              Last name
              <Input name="lastName" autoComplete="family-name" defaultValue={lastName.join(' ')} maxLength={160} required />
            </label>
            <label className={`${fieldClassName} sm:col-span-2`}>
              Phone number
              <Input name="phone" type="tel" autoComplete="tel" defaultValue={registration?.phone || viewer?.user.phone || ''} maxLength={40} required />
            </label>
            {isStudent && <PermissionSlipField blankSlipUrl={retreat.blankSlipUrl} />}
            <SizeField name="shirtSize" label="Shirt size" value={registration?.shirtSize} />
            <SizeField name="crewneckSize" label="Sweater/crewneck size" value={registration?.crewneckSize} />
          </RetreatForm>
        </>
      )}
    </div>
  )
}
