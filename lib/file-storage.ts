// Uploaded files. Uses Vercel Blob unless FILE_STORAGE_DIR names a folder on
// this machine; then files live there and are served, after an access check, by
// /api/files. Same signatures as @vercel/blob so callers don't care which.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { link, mkdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'
import * as blob from '@vercel/blob'
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client'
import { blobUploadExtension } from '@/lib/blob-upload'

export const FILES_ROUTE = '/api/files/'
const LOCAL_TOKEN_PREFIX = 'local:'
const INLINE_TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.pdf': 'application/pdf',
}

export const localFilesEnabled = () => Boolean(process.env.FILE_STORAGE_DIR)

/** Absolute path of a stored file, or null for anything that isn't a plain relative path. */
function resolveFile(pathname: string): string | null {
  const segments = pathname.split('/')
  if (pathname.length > 500 || segments.length < 2 ||
    !segments.every(segment => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(segment))) return null
  return path.join(process.env.FILE_STORAGE_DIR!, ...segments)
}

/** Pathname from a stored `/api/files/...` link, or null for any other URL. */
export function localPathname(url: string): string | null {
  return url.startsWith(FILES_ROUTE) ? url.slice(FILES_ROUTE.length).split('?')[0] : null
}

// Mentor forms accept any file format, so they are only ever downloads.
function fileContentType(pathname: string): string {
  return (!pathname.startsWith('mentor-approval-forms/') && INLINE_TYPES[path.extname(pathname).toLowerCase()]) || 'application/octet-stream'
}

/** Writes a file that must not exist yet. A partial upload never becomes visible. */
async function writeNewFile(pathname: string, body: ReadableStream<Uint8Array>, maxBytes: number) {
  const file = resolveFile(pathname)
  if (!file) throw new Error('Not found')
  await mkdir(path.dirname(file), { recursive: true })
  const partial = `${file}.${randomBytes(8).toString('hex')}.partial`
  let size = 0
  const limit = new Transform({
    transform(chunk, _encoding, done) {
      size += chunk.length
      done(size > maxBytes ? new FileTooLargeError() : null, chunk)
    },
  })
  try {
    await pipeline(Readable.fromWeb(body as NodeReadableStream<Uint8Array>), limit, createWriteStream(partial, { flags: 'wx', mode: 0o600, flush: true }))
    await link(partial, file) // fails if the file already exists
  } finally {
    await rm(partial, { force: true })
  }
}

// Files are served by extension, so one without it gets it from its type.
const extensionFor = (contentType: string) =>
  contentType === 'application/octet-stream' ? '' : `.${blobUploadExtension(contentType)}`

export class FileTooLargeError extends Error {}

export async function put(
  pathname: string, body: File, options: { access: 'public'; contentType: string; addRandomSuffix: boolean; token?: string },
): Promise<{ url: string; downloadUrl: string }> {
  if (!localFilesEnabled()) return blob.put(pathname, body, options)
  const { dir, name, ext } = path.posix.parse(pathname)
  const suffix = options.addRandomSuffix ? `-${randomBytes(16).toString('hex')}` : ''
  const stored = `${dir}/${name}${suffix}${ext || extensionFor(options.contentType)}`
  await writeNewFile(stored, body.stream(), body.size)
  return { url: FILES_ROUTE + stored, downloadUrl: FILES_ROUTE + stored }
}

export async function del(...args: [urls: string | string[], options?: { token?: string }]): Promise<void> {
  if (!localFilesEnabled()) return blob.del(...args)
  // Links from before the move point at Vercel; a local copy never deletes those.
  for (const url of [args[0]].flat()) {
    const file = resolveFile(localPathname(url) ?? '')
    if (file) await rm(file, { force: true })
  }
}

export async function head(pathname: string, options?: { token?: string }) {
  if (!localFilesEnabled()) return blob.head(pathname, options)
  const file = resolveFile(pathname)
  if (!file) throw new Error('Not found')
  const { size } = await stat(file)
  return { pathname, size, contentType: fileContentType(pathname), downloadUrl: FILES_ROUTE + pathname }
}

/** Copies one Vercel Blob file here under the same name. Returns its new link. */
export async function importFile(url: string): Promise<string> {
  const source = new URL(url)
  if (source.protocol !== 'https:' || !source.hostname.endsWith('.public.blob.vercel-storage.com')) throw new Error('Not a Vercel Blob link')
  const response = await fetch(source, { redirect: 'error' })
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status})`)
  let pathname = decodeURIComponent(source.pathname.slice(1)).replace(/[^A-Za-z0-9._/-]/g, '_')
  if (!path.extname(pathname)) pathname += extensionFor(response.headers.get('content-type') ?? 'application/octet-stream')
  await writeNewFile(pathname, response.body, 100 * 1024 * 1024).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EEXIST') throw error // already copied by an earlier run
  })
  return FILES_ROUTE + pathname
}

type UploadToken = { pathname: string; validUntil: number; maximumSizeInBytes: number }
const sign = (payload: string) =>
  createHmac('sha256', process.env.NEXTAUTH_SECRET!).update(`file-upload:${payload}`).digest('base64url')

/** Lets the browser send one file straight to storage. */
export async function createUploadToken(options: Parameters<typeof generateClientTokenFromReadWriteToken>[0] & UploadToken) {
  if (!localFilesEnabled()) return generateClientTokenFromReadWriteToken(options)
  const { pathname, validUntil, maximumSizeInBytes } = options
  const payload = Buffer.from(JSON.stringify({ pathname, validUntil, maximumSizeInBytes })).toString('base64url')
  return `${LOCAL_TOKEN_PREFIX}${payload}.${sign(payload)}`
}

/** Saves a browser upload, or returns false when its token doesn't allow it. */
export async function saveBrowserUpload(pathname: string, token: string, body: ReadableStream<Uint8Array>): Promise<boolean> {
  if (!token.startsWith(LOCAL_TOKEN_PREFIX)) return false
  const [payload, signature = ''] = token.slice(LOCAL_TOKEN_PREFIX.length).split('.')
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false
  const allowed: UploadToken = JSON.parse(Buffer.from(payload, 'base64url').toString())
  if (allowed.pathname !== pathname || allowed.validUntil < Date.now()) return false
  await writeNewFile(pathname, body, allowed.maximumSizeInBytes)
  return true
}

/** The file as a response, or null when it doesn't exist. */
export async function fileResponse(pathname: string): Promise<Response | null> {
  const file = resolveFile(pathname)
  if (!file) return null
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) return null
  const contentType = fileContentType(pathname)
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(info.size),
      'Content-Disposition': contentType === 'application/octet-stream' ? `attachment; filename="${path.basename(file)}"` : 'inline',
      // Names are unique per upload, so the browser may keep its own copy.
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
