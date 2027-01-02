/**
 * The visitor's address, for rate limits. Vercel overwrites x-forwarded-for, but
 * Cloudflare only appends to it, so its first entry can be faked there. Behind a
 * Cloudflare Tunnel set CLIENT_IP_HEADER=cf-connecting-ip, and make sure the
 * tunnel is the only way in: anyone else can send that header too.
 */
export function clientIp(headers: Headers): string {
  const header = process.env.CLIENT_IP_HEADER
  return (header ? headers.get(header) : headers.get('x-forwarded-for')?.split(',')[0])?.trim() || 'unknown'
}
