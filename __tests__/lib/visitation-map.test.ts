import { expect, it } from 'vitest'
import { matchVisitationAddresses, parseVisitationAddress } from '@/lib/visitation-addresses'
import {
  appleVisitationMapUrl,
  suggestVisitationOrder,
  visitationHomes,
  visitationMapUrl,
  wazeVisitationUrl,
  type VisitationPoint,
} from '@/lib/visitation-map'
import type { VisitationMapChild } from '@/types/visitation-map'
it('groups shared addresses, preserves units, and excludes missing addresses', () => {
  const children = ['1 Test St', ' 1  test St ', '1 Test St Apt 2', null].map((homeAddress, index) => ({
    id: String(index),
    homeAddress,
  })) as VisitationMapChild[]
  const homes = visitationHomes(children)
  expect(homes).toHaveLength(2)
  expect(homes[0].children).toHaveLength(2)
})
it('builds an encoded ordered route with no child identities', () => {
  const url = new URL(visitationMapUrl(['1 Test & Main', '2 Test St', '3 Test St'])!)
  expect(url.origin).toBe('https://www.google.com')
  expect(url.searchParams.get('origin')).toBe('1 Test & Main')
  expect(url.searchParams.get('waypoints')).toBe('2 Test St')
  expect(url.searchParams.get('destination')).toBe('3 Test St')
  expect(visitationMapUrl(['1 Test St'])).toContain('/maps/search/')
  expect(visitationMapUrl([])).toBeNull()
  expect(visitationMapUrl(Array(6).fill('1 Test St'))).toBeNull()
  expect(visitationMapUrl(['a'.repeat(2100), 'b'])).toBeNull()
})

it('preserves all intermediate stops in Apple Maps and uses current location for a single home', () => {
  const addresses = ['First', 'A & B', 'Unit #3', 'Fourth', 'Last']
  const url = new URL(appleVisitationMapUrl(addresses)!)
  expect(url.origin).toBe('https://maps.apple.com')
  expect(url.searchParams.get('source')).toBe('First')
  expect(url.searchParams.getAll('waypoint')).toEqual(addresses.slice(1, -1))
  expect(url.searchParams.get('destination')).toBe('Last')
  expect(new URL(appleVisitationMapUrl(['First'])!).searchParams.has('source')).toBe(false)
  expect(appleVisitationMapUrl([])).toBeNull()
})

it('finds the shortest order from the first pin and leaves incomplete trips alone', () => {
  const points = new Map<string, VisitationPoint>([
    ['a', [0, 0]],
    ['b', [0, 3]],
    ['c', [0, 1]],
    ['d', [0, 2]],
  ])
  const ids = ['a', 'b', 'c', 'd']
  expect(suggestVisitationOrder(ids, points)).toEqual(['a', 'c', 'd', 'b'])
  expect(ids).toEqual(['a', 'b', 'c', 'd'])
  points.delete('b')
  expect(suggestVisitationOrder(ids, points)).toEqual(ids)
})

it('matches apartment addresses to a building but skips conflicting ZIP codes and ambiguous pins', () => {
  const index = [
    '10 North First Street\t07306\t40.72\t-74.06',
    '12 North First Street\t07306\t40.73\t-74.06',
    '12 North First Street\t07306\t40.75\t-74.06',
  ].join('\n')
  const apartment = '10 N First St, Apt 3, Jersey City, NJ 07306'
  const home = '10 North First Street, Jersey City, New Jersey'
  const result = matchVisitationAddresses(index, [
    apartment,
    home,
    '10 N First St, Jersey City, NJ 07302',
    '12 N First St, Jersey City, NJ 07306',
  ])
  expect(result).toEqual(
    new Map([
      [apartment, [40.72, -74.06]],
      [home, [40.72, -74.06]],
    ]),
  )
  expect(parseVisitationAddress('10 N First St, Staten Island, NY 10301')).toBeNull()
})

it('sends a single pin or an address to Waze', () => {
  const pin = new URL(wazeVisitationUrl('40.72,-74.06', true))
  expect(pin.searchParams.get('ll')).toBe('40.72,-74.06')
  expect(pin.searchParams.get('navigate')).toBe('yes')
  const search = new URL(wazeVisitationUrl('1 Test & Main', false))
  expect(search.searchParams.get('q')).toBe('1 Test & Main')
  expect(search.searchParams.has('ll')).toBe(false)
})
