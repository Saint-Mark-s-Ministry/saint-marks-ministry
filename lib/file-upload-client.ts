import { put as putBlob } from '@vercel/blob/client'

/** Sends a file straight to storage with the token from a `prepare` request. */
export async function uploadFile(...args: Parameters<typeof putBlob>): Promise<{ pathname: string }> {
  const [pathname, body, options] = args
  if (!options.token.startsWith('local:')) return putBlob(pathname, body, options)
  const response = await fetch(`/api/files/${pathname}`, {
    method: 'PUT', headers: { 'x-upload-token': options.token, 'Content-Type': 'application/octet-stream' }, body: body as File,
  })
  if (!response.ok) throw new Error('Unable to upload the file right now. Please try again.')
  return { pathname }
}
