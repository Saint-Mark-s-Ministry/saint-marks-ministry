'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Download, FileSpreadsheet, Search } from 'lucide-react'
import { Panel } from '@/components/ds/panel'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RETREAT_ATTENDEE_ROLES, RETREAT_REGISTRATION_API, RETREAT_SIZES, retreatSlipPath } from '@/lib/retreat-registration'
import { columns, cellText, type Column, type Attendee } from '@/lib/retreat-roster-columns'
import { RetreatForm } from './retreat-form'

const fieldClassName = 'flex min-w-0 flex-col gap-1.5 text-sm font-medium text-ink'
const selectClassName = 'h-10 rounded-md border border-line bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent-ink'

const dataColumns = columns.slice(1)

function compareRows(a: Attendee, b: Attendee, column: Column) {
  if (column === 'shirtSize' || column === 'crewneckSize') {
    return RETREAT_SIZES.findIndex(size => size === a[column]) - RETREAT_SIZES.findIndex(size => size === b[column])
  }
  if (column === 'paymentAmount') return Number(a.paymentAmount) - Number(b.paymentAmount)
  if (column === 'registeredAt') return a.registeredAt.localeCompare(b.registeredAt)
  return cellText(a, column).localeCompare(cellText(b, column), 'en', { numeric: true, sensitivity: 'base' })
}

function AttendeeEditor({ attendee, retreatKey }: { attendee: Attendee; retreatKey: string }) {
  return (
    <Dialog>
      <DialogTrigger className="cursor-pointer text-left font-medium text-accent-ink hover:underline" aria-label={`Edit ${attendee.fullName}`}>
        {attendee.fullName}
      </DialogTrigger>
      <DialogContent scrollable>
        <DialogTitle>{attendee.fullName}</DialogTitle>
        <DialogDescription>{[attendee.email, attendee.phone].filter(Boolean).join(' · ')}</DialogDescription>
        <RetreatForm action={`${RETREAT_REGISTRATION_API}/roster`} label="Save attendee details">
          <input type="hidden" name="retreatKey" value={retreatKey} />
          <input type="hidden" name="registrationId" value={attendee.id} />
          <label className={fieldClassName}>Paid<Input name="paid" maxLength={120} defaultValue={attendee.paid ?? ''} /></label>
          <label className={fieldClassName}>Amount<Input name="paymentAmount" type="number" min="0" max="99999999.99" step="0.01" defaultValue={attendee.paymentAmount} /></label>
          <label className={fieldClassName}>Who received payment<Input name="paymentReceivedBy" maxLength={120} defaultValue={attendee.paymentReceivedBy ?? ''} /></label>
          <label className={fieldClassName}>How they paid<Input name="paymentMethod" maxLength={120} defaultValue={attendee.paymentMethod ?? ''} /></label>
          <label className={fieldClassName}>Cabin assignment<Input name="cabinAssignment" maxLength={120} defaultValue={attendee.cabinAssignment ?? ''} /></label>
          <label className={fieldClassName}>
            Servant/Student
            <select name="attendeeRole" className={selectClassName} defaultValue={attendee.attendeeRole}>
              {RETREAT_ATTENDEE_ROLES.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" name="trackingCheckbox" defaultChecked={attendee.trackingCheckbox ?? false} />Column 14</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="attended" defaultChecked={attendee.attended ?? false} />Attendance</label>
        </RetreatForm>
      </DialogContent>
    </Dialog>
  )
}

export function RetreatRoster({ attendees, retreatKey, readOnly }: {
  attendees: Attendee[]
  retreatKey: string
  readOnly: boolean
}) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ column: Column; descending: boolean } | null>(null)
  const query = search.trim().toLowerCase()
  const rows = attendees.filter(attendee =>
    !query || columns.some(([column]) => cellText(attendee, column).toLowerCase().includes(query))
  )
  if (sort) {
    rows.sort((a, b) => compareRows(a, b, sort.column) * (sort.descending ? -1 : 1))
  }

  return (
    <Panel
      title="Attendees"
      description={query ? `${rows.length} of ${attendees.length} registered` : `${attendees.length} registered`}
      actions={!readOnly && attendees.length > 0 && (
        <a
          href={`${RETREAT_REGISTRATION_API}/export?${new URLSearchParams({ retreatKey })}`}
          download
          className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline"
          aria-label="Download Excel file of all registrations for this retreat"
        >
          <FileSpreadsheet className="size-4" aria-hidden />
          Download Excel
        </a>
      )}
      bodyClassName="min-w-0"
      toolbar={attendees.length > 0 && (
        <div className="relative w-full sm:max-w-xs">
          <Search aria-hidden className="absolute top-3 left-3 size-4 text-ink-3" />
          <Input
            type="search"
            aria-label="Search attendees"
            placeholder="Search attendees"
            className="pl-9"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
        </div>
      )}
    >
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-ink-3">{query ? 'No matching attendees.' : 'No registrations yet.'}</p>
      ) : (
        <div className="max-h-[65vh] overflow-auto" tabIndex={0} role="region" aria-label="Retreat registrations">
          <table className="w-full border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                {columns.map(([column, label]) => {
                  const active = sort?.column === column
                  const Icon = active ? sort.descending ? ArrowDown : ArrowUp : ArrowUpDown
                  return (
                    <th
                      key={column}
                      scope="col"
                      aria-sort={active ? sort.descending ? 'descending' : 'ascending' : undefined}
                      className="sticky top-0 z-10 border-r border-b border-line bg-raised text-xs font-medium text-ink-2 first:left-0 first:z-20"
                    >
                      <button
                        type="button"
                        className="flex h-10 w-full cursor-pointer items-center gap-2 px-3 whitespace-nowrap hover:bg-hover"
                        onClick={() => setSort({ column, descending: active && !sort.descending })}
                      >
                        {label}
                        <Icon aria-hidden className="size-3.5" />
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(attendee => (
                <tr key={attendee.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 min-w-36 max-w-48 border-r border-b border-line bg-surface px-3 py-2 font-medium break-words group-hover:bg-hover">
                    {readOnly ? attendee.fullName : <AttendeeEditor attendee={attendee} retreatKey={retreatKey} />}
                  </th>
                  {dataColumns.map(([column]) => (
                    <td key={column} className="max-w-64 border-r border-b border-line px-3 py-2 break-words text-ink-2 group-hover:bg-hover">
                      {column === 'permissionSlipContentType' && attendee.permissionSlipContentType && attendee.userId ? (
                        <a
                          href={retreatSlipPath(retreatKey, attendee.userId)}
                          aria-label={`Download permission slip for ${attendee.fullName}`}
                          className="inline-flex items-center gap-1 text-accent-ink hover:underline"
                        >
                          <Download className="size-3.5" aria-hidden /> Uploaded
                        </a>
                      ) : cellText(attendee, column) || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
