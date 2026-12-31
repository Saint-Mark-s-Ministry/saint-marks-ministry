import type { Retreat } from '@prisma/client'
import { Input } from '@/components/ui/input'
import { RETREAT_FLYER_TYPES, RETREAT_REGISTRATION_API } from '@/lib/retreat-registration'
import { RetreatForm } from './retreat-form'

const labelClass = 'flex min-w-0 flex-col gap-1.5 text-sm font-medium text-ink'

export function RetreatScheduleForm({ retreat }: { retreat?: Omit<Retreat, 'flyerPhoto' | 'flyerContentType'> }) {
  return (
    <RetreatForm action={`${RETREAT_REGISTRATION_API}/schedule`} label={retreat ? 'Save schedule' : 'Schedule retreat'}>
      {retreat && <input type="hidden" name="retreatKey" value={retreat.id} />}
      <label className={labelClass}>
        Retreat name
        <Input name="title" maxLength={120} defaultValue={retreat?.title ?? 'Servants Prep Retreat'} required />
      </label>
      <label className={labelClass}>
        Location
        <Input name="location" maxLength={160} defaultValue={retreat?.location ?? ''} />
      </label>
      <label className={labelClass}>
        Retreat starts
        <Input type="date" name="startsOn" defaultValue={retreat?.startsOn?.toISOString().slice(0, 10)} required />
      </label>
      <label className={labelClass}>
        Retreat ends
        <Input type="date" name="endsOn" defaultValue={retreat?.endsOn?.toISOString().slice(0, 10)} required />
      </label>
      <label className={labelClass}>
        Registration opens
        <Input type="date" name="opensOn" defaultValue={retreat?.opensOn?.toISOString().slice(0, 10)} required />
      </label>
      <label className={labelClass}>
        Registration closes
        <Input type="date" name="closesOn" defaultValue={retreat?.closesOn?.toISOString().slice(0, 10)} required />
      </label>
      <p className="text-xs text-ink-3 sm:col-span-2">Opening and closing dates are inclusive and follow Eastern time.</p>
      <label className={`${labelClass} sm:col-span-2`}>
        Blank permission slip link (optional)
        <Input
          name="blankSlipUrl"
          type="url"
          maxLength={2048}
          placeholder="https://"
          defaultValue={retreat?.blankSlipUrl ?? ''}
        />
        <span className="text-xs font-normal text-ink-3">Use a PDF download link or a Google Doc that students can access.</span>
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        {retreat?.flyerUpdatedAt ? 'Replace flyer photo' : 'Flyer photo'}
        <Input type="file" name="flyerPhoto" accept={RETREAT_FLYER_TYPES.join(',')} />
        <span className="text-xs font-normal text-ink-3">Optional. JPG, PNG, or WebP up to 4 MB.</span>
      </label>
    </RetreatForm>
  )
}
