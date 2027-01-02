import { afterEach, expect, it, vi } from 'vitest'
import { clientIp } from '@/lib/client-ip'

afterEach(() => vi.unstubAllEnvs())

it('uses the first forwarded address by default', () => {
  expect(clientIp(new Headers({ 'x-forwarded-for': '192.0.2.1, 10.0.0.1' }))).toBe('192.0.2.1')
  expect(clientIp(new Headers())).toBe('unknown')
})

it('ignores a faked forwarded address when a trusted header is named', () => {
  vi.stubEnv('CLIENT_IP_HEADER', 'cf-connecting-ip')
  expect(clientIp(new Headers({ 'x-forwarded-for': '1.2.3.4, 192.0.2.1', 'cf-connecting-ip': '192.0.2.1' }))).toBe('192.0.2.1')
  expect(clientIp(new Headers({ 'x-forwarded-for': '1.2.3.4' }))).toBe('unknown')
})
