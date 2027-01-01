import { describe, expect, it } from 'vitest'
import { retreatFlyerContentType } from '@/lib/retreat-flyer'

describe('retreat flyer uploads', () => {
  it('recognizes the supported image headers', () => {
    expect(retreatFlyerContentType(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg')
    expect(retreatFlyerContentType(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png')
    expect(retreatFlyerContentType(new TextEncoder().encode('RIFF0123WEBP'))).toBe('image/webp')
  })

  it('rejects empty, unsupported, and differently typed RIFF files', () => {
    expect(retreatFlyerContentType(new Uint8Array())).toBeNull()
    expect(retreatFlyerContentType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(retreatFlyerContentType(new TextEncoder().encode('RIFF0123WAVE'))).toBeNull()
  })
})
