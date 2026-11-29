import { expect, it } from 'vitest'
import { visitationHomes, visitationMapUrl } from '@/lib/visitation-map'
import type { VisitationMapChild } from '@/types/visitation-map'
it('groups shared addresses, preserves units, and excludes missing addresses', () => {
 const children = ['1 Test St', ' 1  test St ', '1 Test St Apt 2', null].map((homeAddress, index) => ({ id: String(index), homeAddress })) as VisitationMapChild[]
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
