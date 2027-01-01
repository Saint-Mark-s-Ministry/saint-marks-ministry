import { RETREAT_FLYER_TYPES } from './retreat-registration'

const signatures: readonly { type: typeof RETREAT_FLYER_TYPES[number]; bytes: readonly number[] }[] = [
  { type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
]

export function retreatFlyerContentType(bytes: Uint8Array) {
  const signature = signatures.find(({ bytes: header }) => header.every((byte, index) => bytes[index] === byte))
  if (signature) return signature.type

  if (String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp'

  return null
}
