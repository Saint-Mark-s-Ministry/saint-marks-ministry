'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { Button } from '@/components/ui/button'
import { VisitationStopNavigation } from './visitation-stop-navigation'
import Link from 'next/link'
import { VISITATION_GUIDE_HREF } from '@/lib/guides'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, CirclePlay, ExternalLink, GripVertical, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useVisitationMap } from '@/lib/swr'
import {
  MAX_VISITATION_STOPS,
  appleVisitationMapUrl,
  suggestVisitationOrder,
  visitationHomes,
  visitationMapUrl,
  type VisitationPoint,
} from '@/lib/visitation-map'

const StreetMap = dynamic(() => import('./visitation-street-map'), {
  ssr: false,
  loading: () => <p role="status">Loading street map…</p>,
})

function SortableStop({
  id,
  address,
  index,
  remove,
}: {
  id: string
  address: string
  index: number
  remove: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative flex items-center rounded-lg border border-line bg-surface text-sm ${isDragging ? 'z-10 shadow-lg' : ''}`}
    >
      <Button
        ref={setActivatorNodeRef}
        variant="ghost"
        size="icon"
        className="size-10 touch-none cursor-grab active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label={'Reorder stop ' + (index + 1)}
      >
        <GripVertical aria-hidden />
      </Button>
      <span className="min-w-0 flex-1 py-2 wrap-anywhere">
        {index + 1}. {address}
      </span>
      <Button
        size="icon"
        variant="ghost"
        className="size-10"
        aria-label={'Remove stop ' + (index + 1)}
        onClick={() => remove(id)}
      >
        <X aria-hidden />
      </Button>
    </li>
  )
}

function Planner({ viewerId }: { viewerId: string }) {
  const { data, error, isLoading, isValidating, mutate } = useVisitationMap(viewerId)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const [selected, setSelected] = useState<string[]>([])
  const [classId, setClassId] = useState('all')
  const [search, setSearch] = useState('')
  const [showStopNavigation, setShowStopNavigation] = useState(false)
  const [showMap, setShowMap] = useState(true)
  const [previousOrder, setPreviousOrder] = useState<string[] | null>(null)
  const [alreadyShortest, setAlreadyShortest] = useState(false)
  const [manualPoints, setManualPoints] = useState(() => new Map<string, VisitationPoint>())
  const homes = useMemo(() => {
    if (!data || data.viewerId !== viewerId) return []
    return visitationHomes(data.children)
  }, [data, viewerId])
  const stops = useMemo(
    () => selected.flatMap((id) => homes.filter((home) => home.id === id)),
    [homes, selected],
  )
  const points = useMemo(() => {
    const result = new Map<string, VisitationPoint>()
    for (const home of homes) {
      const point = manualPoints.get(home.id) ?? home.children[0].point
      if (point) result.set(home.id, point)
    }
    return result
  }, [homes, manualPoints])
  // Never render stale private data on reopening, identity change, or access denial.
  if (isLoading || isValidating) return <p role="status">Checking address access…</p>
  if (error || !data || data.viewerId !== viewerId)
    return (
      <div role="alert">
        Could not load addresses. Your access may have changed.{' '}
        <Button variant="outline" onClick={() => void mutate()}>
          Retry
        </Button>
      </div>
    )
  const locations = stops.map((home) => points.get(home.id)?.join(',') ?? home.address)
  const url = visitationMapUrl(locations)
  const appleUrl = appleVisitationMapUrl(locations)
  const missingPins = stops.filter((stop) => !points.has(stop.id)).length
  const changeOrder = (ids: string[]) => {
    setSelected(ids)
    setPreviousOrder(null)
    setAlreadyShortest(false)
  }
  const suggestRoute = () => {
    const current = stops.map((stop) => stop.id)
    const suggested = suggestVisitationOrder(current, points)
    if (suggested.every((id, index) => id === current[index])) {
      setAlreadyShortest(true)
      return
    }
    setPreviousOrder(current)
    setSelected(suggested)
    setAlreadyShortest(false)
  }
  const classes = [...new Map(data.children.map((child) => [child.classId, child.className])).entries()]
  const visible = homes.filter((home) =>
    home.children.some(
      (child) =>
        (classId === 'all' || child.classId === classId) &&
        (child.firstName + ' ' + child.lastName + ' ' + home.address)
          .toLowerCase()
          .includes(search.toLowerCase().trim()),
    ),
  )
  const missing = data.children.filter(
    (child) => !child.homeAddress?.trim() && (classId === 'all' || child.classId === classId),
  )
  const remove = (id: string) => {
    const remaining = stops.filter((stop) => stop.id !== id)
    changeOrder(remaining.map((stop) => stop.id))
  }
  const stopIds = stops.map((stop) => stop.id)
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <p className="text-sm text-ink-3">Children at the same address share a stop.</p>
        <label className="block text-sm">
          Class
          <select
            aria-label="Map class"
            className="ml-2 rounded border p-2"
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
          >
            <option value="all">All my classes</option>
            {classes.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Input
          aria-label="Find a home"
          placeholder="Find a child or address"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded border border-line">
          {visible.map((home) => (
            <li key={home.id} className="p-3">
              <label className="flex items-start gap-3 wrap-anywhere">
                <input
                  type="checkbox"
                  checked={stops.some((stop) => stop.id === home.id)}
                  disabled={
                    stops.length >= MAX_VISITATION_STOPS && !stops.some((stop) => stop.id === home.id)
                  }
                  onChange={(event) =>
                    event.target.checked
                      ? changeOrder([...stops.map((stop) => stop.id), home.id])
                      : remove(home.id)
                  }
                />
                <span>
                  <span className="block font-medium">
                    {home.children.map((child) => child.firstName + ' ' + child.lastName).join(', ')}
                  </span>
                  <span className="text-sm text-ink-3">{home.address}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {visible.length === 0 && (
          <p>No homes match. Add missing addresses through the child’s family record.</p>
        )}
        {missing.length > 0 && (
          <details>
            <summary>{missing.length} children without an address</summary>
            <ul>
              {missing.map((child) => (
                <li key={child.id}>
                  {child.firstName} {child.lastName} — {child.className}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-medium">
            Trip order ({stops.length}/{MAX_VISITATION_STOPS})
          </h3>
          <Button variant="outline" size="sm" onClick={() => setShowMap(!showMap)}>
            {showMap ? 'Hide map' : 'Show street map'}
          </Button>
        </div>
        {showMap ? (
          <>
            <StreetMap
              stops={stops}
              points={points}
              onPlace={(id, point) => {
                setManualPoints((previous) => new Map(previous).set(id, point))
                setAlreadyShortest(false)
                setPreviousOrder(null)
              }}
            />
          </>
        ) : (
          <p className="text-sm text-ink-3">Place pins on the map for homes without a location.</p>
        )}
        {stops.length > 0 && missingPins > 0 && (
          <p className="text-sm text-ink-3">
            Place a pin for {missingPins === 1 ? 'the unmatched address' : 'each unmatched address'}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button disabled={!stops.length}>
                Open in Maps <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              {url && (
                <DropdownMenuItem asChild>
                  <a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                    Google Maps <ExternalLink className="ml-auto" />
                  </a>
                </DropdownMenuItem>
              )}
              {appleUrl && (
                <DropdownMenuItem asChild>
                  <a href={appleUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                    Apple Maps <ExternalLink className="ml-auto" />
                  </a>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setShowStopNavigation(true)}>
                Waze &amp; other apps
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {showStopNavigation && (
            <VisitationStopNavigation
              stops={stops.map((stop, index) => ({
                address: stop.address,
                location: locations[index],
                pinned: points.has(stop.id),
              }))}
              onClose={() => setShowStopNavigation(false)}
            />
          )}
          {stops.length >= 3 && (
            <Button variant="outline" disabled={missingPins > 0} onClick={suggestRoute}>
              Suggest route
            </Button>
          )}
          {previousOrder && (
            <Button variant="ghost" onClick={() => changeOrder(previousOrder)}>
              Undo suggestion
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              changeOrder([])
              setManualPoints(new Map())
            }}
          >
            Clear trip
          </Button>
        </div>
        {stops.length >= 3 && (
          <p className="text-sm text-ink-3" role="status">
            {missingPins > 0
              ? 'Place a pin for each home to suggest a route.'
              : alreadyShortest
                ? 'This order already has the shortest straight-line distance from stop 1.'
                : previousOrder
                  ? 'Stops reordered by shortest straight-line distance from stop 1.'
                  : 'Keeps stop 1 fixed and minimizes straight-line distance.'}
          </p>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (!over || active.id === over.id) return
            const from = stopIds.findIndex((id) => id === active.id)
            const to = stopIds.findIndex((id) => id === over.id)
            if (from >= 0 && to >= 0) changeOrder(arrayMove(stopIds, from, to))
          }}
        >
          <SortableContext items={stopIds} strategy={verticalListSortingStrategy}>
            <ol className="space-y-1">
              {stops.map((home, index) => (
                <SortableStop
                  key={home.id}
                  id={home.id}
                  address={home.address}
                  index={index}
                  remove={remove}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        {stops.length > 0 && (
          <p className="text-sm text-ink-3">
            Drag the handles to change the visit order.
            <span className="mt-1 block">
              Your chosen app receives the locations you send. Keep the route link private.
            </span>
          </p>
        )}
        {stops.length > 0 && (!url || !appleUrl) && (
          <p role="alert">This route link is too long. Remove a stop and try again.</p>
        )}
      </div>
    </div>
  )
}

export function VisitationMapPlanner({ viewerId }: { viewerId?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" disabled={!viewerId} onClick={() => setOpen(true)}>
        Plan visitation map
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl md:max-w-5xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-3 pr-6">
              <DialogTitle>Visitation map</DialogTitle>
              <Link
                href={VISITATION_GUIDE_HREF}
                className="inline-flex items-center gap-1 text-sm text-accent-ink hover:underline"
              >
                <CirclePlay className="size-4" aria-hidden />
                Watch map guide
              </Link>
            </div>
            <DialogDescription>
              Choose up to five homes. Check each pin before driving. VersaTiles receives the map area you
              view.
            </DialogDescription>
          </DialogHeader>
          {open && viewerId && <Planner key={viewerId} viewerId={viewerId} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
