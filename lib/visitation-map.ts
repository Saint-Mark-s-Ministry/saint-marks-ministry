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

/** Only addresses go to Maps, never children's names or pastoral records. */
export function visitationMapUrl(addresses: string[]): string | null {
  if (!addresses.length || addresses.length > MAX_VISITATION_STOPS || addresses.some(address => !address.trim())) return null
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
