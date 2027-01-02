import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzip } from 'node:zlib'
import { promisify } from 'node:util'
import index from '@/private/visitation-addresses/nj.json'
import { normalizeHomeAddress } from '@/lib/address'
import type { VisitationPoint } from '@/lib/visitation-map'

const decompress = promisify(gunzip)

function streetKey(street: string) {
  return street
    .toLowerCase()
    .replace(/[.’']/g, '')
    .replace(/\bnorth\b/g, 'n')
    .replace(/\bsouth\b/g, 's')
    .replace(/\beast\b/g, 'e')
    .replace(/\bwest\b/g, 'w')
    .replace(/\s+/g, ' ')
    .trim()
}

// Match the building only. The planner still groups and displays each unit separately.
export function parseVisitationAddress(address: string) {
  const normalized = normalizeHomeAddress(address)?.replace(/,?\s*\bNew Jersey\b/i, ', NJ')
  const match = normalized?.match(/^(.+),\s*([^,]+),\s*NJ(?:\s+(\d{5})(?:-\d{4})?)?$/i)
  if (!match) return null
  const street = match[1].replace(/(?:,\s*|\s+)(?:Apt|Unit|Fl|#)\s*[^,]+$/i, '')
  const city = match[2].toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!city || !/^\d/.test(street) || street.includes(',')) return null
  return { street: streetKey(street), city, zip: match[3] }
}

export function matchVisitationAddresses(data: string, addresses: string[]) {
  const wanted = new Map<string, string[]>()
  for (const address of addresses) {
    const parsed = parseVisitationAddress(address)
    if (!parsed) continue
    const key = parsed.street + '|' + (parsed.zip ?? '')
    const group = wanted.get(key) ?? []
    group.push(address)
    wanted.set(key, group)
  }
  const numbers = new Set([...wanted.keys()].map((key) => key.split(' ')[0]))
  const points = new Map<string, VisitationPoint>()
  const ambiguous = new Set<string>()
  for (const row of data.split('\n')) {
    const [street, postal, lat, lng] = row.split('\t')
    if (!numbers.has(street.split(' ', 1)[0].toLowerCase())) continue
    const normalized = normalizeHomeAddress(street)
    if (!normalized || !lat || !lng) continue
    const key = streetKey(normalized)
    const point: VisitationPoint = [Number(lat), Number(lng)]
    if (!point.every(Number.isFinite)) continue
    for (const address of [...(wanted.get(key + '|' + postal) ?? []), ...(wanted.get(key + '|') ?? [])]) {
      const previous = points.get(address)
      if (previous && (previous[0] !== point[0] || previous[1] !== point[1])) {
        ambiguous.add(address)
      }
      points.set(address, point)
    }
  }
  for (const address of ambiguous) points.delete(address)
  return points
}

export async function lookupVisitationAddresses(addresses: string[]) {
  const byCity = new Map<string, string[]>()
  for (const address of new Set(addresses)) {
    const parsed = parseVisitationAddress(address)
    if (!parsed) continue
    const group = byCity.get(parsed.city) ?? []
    group.push(address)
    byCity.set(parsed.city, group)
  }
  const result = new Map<string, VisitationPoint>()
  if (!byCity.size) return result
  const towns: Record<string, number[]> = index
  try {
    const file = await open(join(process.cwd(), 'private', 'visitation-addresses', 'nj.bin'), 'r')
    try {
      for (const [city, group] of byCity) {
        if (!Object.hasOwn(towns, city)) continue
        const [offset, size] = towns[city]
        const bytes = Buffer.alloc(size)
        const { bytesRead } = await file.read(bytes, 0, size, offset)
        if (bytesRead !== size) continue
        const data = await decompress(bytes)
        for (const [address, point] of matchVisitationAddresses(data.toString(), group)) {
          result.set(address, point)
        }
      }
    } finally {
      await file.close()
    }
  } catch {
    // A missing or damaged index leaves the planner usable with manual pins.
    console.warn('Visitation address index unavailable')
  }
  return result
}
