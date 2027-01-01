import { distanceMeters } from '@/lib/meeting-geofence'
import type { VisitationMapChild } from '@/types/visitation-map'

// Three intermediate waypoints work on mobile Google Maps as well as desktop.
export const MAX_VISITATION_STOPS = 5
export function visitationHomes(children: VisitationMapChild[]) {
  const homes = new Map<string, { id: string; address: string; children: VisitationMapChild[] }>()
  for (const child of children) {
    const address = child.homeAddress?.trim()
    if (!address) continue
    const key = address.replace(/\s+/g, ' ').toLowerCase()
    const home = homes.get(key)
    if (home) home.children.push(child)
    else homes.set(key, { id: key, address, children: [child] })
  }
  return [...homes.values()].sort((a, b) => a.address.localeCompare(b.address))
}

export type VisitationPoint = [number, number]

/** Keep the first stop fixed. At five homes there are at most 24 orders to compare. */
export function suggestVisitationOrder(ids: string[], points: ReadonlyMap<string, VisitationPoint>) {
  if (ids.length < 3 || ids.length > MAX_VISITATION_STOPS) return ids
  const locations = ids.map((id) => points.get(id))
  if (!locations.every((point) => point !== undefined)) return ids
  const positions = locations.map(([latitude, longitude]) => ({ latitude, longitude }))

  let bestOrder = ids
  let bestDistance = Infinity
  function visit(order: number[], remaining: number[], distance: number) {
    if (distance >= bestDistance) return
    if (!remaining.length) {
      bestDistance = distance
      bestOrder = order.map((index) => ids[index])
      return
    }
    const previous = positions[order[order.length - 1]]
    for (const next of remaining) {
      visit(
        [...order, next],
        remaining.filter((index) => index !== next),
        distance + distanceMeters(previous, positions[next]),
      )
    }
  }
  visit([0], ids.map((_, index) => index).slice(1), 0)
  return bestOrder
}

/** Only locations go to Maps, never children's names or pastoral records. */
export function visitationMapUrl(addresses: string[]): string | null {
  if (
    !addresses.length ||
    addresses.length > MAX_VISITATION_STOPS ||
    addresses.some((address) => !address.trim())
  )
    return null
  const params = new URLSearchParams({ api: '1' })
  if (addresses.length === 1) {
    params.set('query', addresses[0])
    const url = 'https://www.google.com/maps/search/?' + params
    return url.length <= 2048 ? url : null
  }
  params.set('origin', addresses[0])
  params.set('destination', addresses[addresses.length - 1])
  params.set('travelmode', 'driving')
  if (addresses.length > 2) params.set('waypoints', addresses.slice(1, -1).join('|'))
  const url = 'https://www.google.com/maps/dir/?' + params
  return url.length <= 2048 ? url : null
}

export function appleVisitationMapUrl(addresses: string[]): string | null {
  if (
    !addresses.length ||
    addresses.length > MAX_VISITATION_STOPS ||
    addresses.some((address) => !address.trim())
  )
    return null
  const params = new URLSearchParams({ mode: 'driving', destination: addresses[addresses.length - 1] })
  if (addresses.length > 1) params.set('source', addresses[0])
  for (const waypoint of addresses.slice(1, -1)) params.append('waypoint', waypoint)
  const url = 'https://maps.apple.com/directions?' + params
  return url.length <= 2048 ? url : null
}

export function wazeVisitationUrl(location: string, pinned: boolean) {
  const params = new URLSearchParams(pinned ? { ll: location, navigate: 'yes' } : { q: location })
  return 'https://www.waze.com/ul?' + params
}
