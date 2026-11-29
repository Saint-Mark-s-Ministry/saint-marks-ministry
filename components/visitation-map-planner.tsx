'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useVisitationMap } from '@/lib/swr'
import { MAX_VISITATION_STOPS, visitationHomes, visitationMapUrl } from '@/lib/visitation-map'

function Planner({ viewerId }: { viewerId: string }) {
  const { data, error, isLoading, isValidating, mutate } = useVisitationMap(viewerId)
  const [selected, setSelected] = useState<string[]>([])
  const [classId, setClassId] = useState('all')
  const [search, setSearch] = useState('')
  // Never render stale private data on reopening, identity change, or access denial.
  if (isLoading || isValidating) return <p role="status">Checking address access…</p>
  if (error || !data || data.viewerId !== viewerId) return <div role="alert">Could not load addresses. Your access may have changed. <Button variant="outline" onClick={() => void mutate()}>Retry</Button></div>
  const homes = visitationHomes(data.children)
  const stops = selected.flatMap(id => { const home = homes.find(item => item.id === id); return home ? [home] : [] })
  const url = visitationMapUrl(stops.map(home => home.address))
  const classes = [...new Map(data.children.map(child => [child.classId, child.className])).entries()]
  const visible = homes.filter(home => home.children.some(child =>
    (classId === 'all' || child.classId === classId) &&
    (child.firstName + ' ' + child.lastName + ' ' + home.address).toLowerCase().includes(search.toLowerCase().trim())))
  const missing = data.children.filter(child => !child.homeAddress?.trim() && (classId === 'all' || child.classId === classId))
  const move = (index: number, offset: number) => {
    const next = stops.map(home => home.id)
    const other = index + offset
    ;[next[index], next[other]] = [next[other], next[index]]
    setSelected(next)
  }
  return <div className="space-y-4">
    <p className="text-sm text-ink-3">Only children in your authorized current-year classes are listed. Homes at the same address share a stop. Choose up to {MAX_VISITATION_STOPS} homes per trip.</p>
    <label className="block text-sm">Class<select aria-label="Map class" className="ml-2 rounded border p-2" value={classId} onChange={event => setClassId(event.target.value)}><option value="all">All my classes</option>{classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    <Input aria-label="Find a home" placeholder="Find a child or address" value={search} onChange={event => setSearch(event.target.value)} />
    <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded border border-line">{visible.map(home => <li key={home.id} className="p-3"><label className="flex items-start gap-3"><input type="checkbox" checked={stops.some(stop => stop.id === home.id)} disabled={stops.length >= MAX_VISITATION_STOPS && !stops.some(stop => stop.id === home.id)} onChange={event => setSelected(event.target.checked ? [...stops.map(stop => stop.id), home.id] : stops.filter(stop => stop.id !== home.id).map(stop => stop.id))} /><span><span className="block font-medium">{home.children.map(child => child.firstName + ' ' + child.lastName).join(', ')}</span><span className="text-sm text-ink-3">{home.address}</span></span></label></li>)}</ul>
    {visible.length === 0 && <p>No homes match. Add missing addresses through the child’s family record.</p>}
    {missing.length > 0 && <details><summary>{missing.length} children without an address</summary><ul>{missing.map(child => <li key={child.id}>{child.firstName} {child.lastName} — {child.className}</li>)}</ul></details>}
    <h3 className="font-medium">Trip order ({stops.length}/{MAX_VISITATION_STOPS})</h3>
    <ol className="space-y-2">{stops.map((home, index) => <li key={home.id} className="flex flex-wrap items-center gap-2 text-sm"><span className="min-w-0 flex-1">{index + 1}. {home.address}</span><Button size="sm" variant="outline" aria-label={'Move stop ' + (index + 1) + ' up'} disabled={index === 0} onClick={() => move(index, -1)}>Up</Button><Button size="sm" variant="outline" aria-label={'Move stop ' + (index + 1) + ' down'} disabled={index === stops.length - 1} onClick={() => move(index, 1)}>Down</Button><Button size="sm" variant="ghost" aria-label={'Remove stop ' + (index + 1)} onClick={() => setSelected(stops.filter(stop => stop.id !== home.id).map(stop => stop.id))}>Remove</Button></li>)}</ol>
    <p className="text-sm text-ink-3">Opening the map sends only the selected addresses to Google Maps, not children’s names or care notes. Nothing is sent to a map provider until you open it. The route starts at the first home; confirm locations and adjust your starting point in Maps. Stop order is manual, not optimized. Do not share the resulting link publicly.</p>
    {url ? <Button asChild><a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Open selected homes in Google Maps</a></Button> : <Button disabled>Choose homes to map</Button>}
    {stops.length > 0 && !url && <p role="alert">This route link is too long. Remove a stop and try again.</p>}
    <Button variant="ghost" onClick={() => setSelected([])}>Clear trip</Button>
  </div>
}

export function VisitationMapPlanner({ viewerId }: { viewerId?: string }) {
  const [open, setOpen] = useState(false)
  return <><Button variant="outline" disabled={!viewerId} onClick={() => setOpen(true)}>Plan visitation map</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Visitation map</DialogTitle><DialogDescription>Choose homes across your classes and open a multi-stop map to plan one day’s visits.</DialogDescription></DialogHeader>{open && viewerId && <Planner key={viewerId} viewerId={viewerId} />}</DialogContent></Dialog></>
}
