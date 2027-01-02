// @vitest-environment node
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const blob = vi.hoisted(() => ({ put: vi.fn(), del: vi.fn(), head: vi.fn(), token: vi.fn() }))
vi.mock('@vercel/blob', () => ({ put: blob.put, del: blob.del, head: blob.head }))
vi.mock('@vercel/blob/client', () => ({ generateClientTokenFromReadWriteToken: blob.token }))
import { createUploadToken, del, fileResponse, FileTooLargeError, head, importFile, localPathname, put, saveBrowserUpload } from '@/lib/file-storage'

const image = (text = 'photo') => new File([text], 'photo.png', { type: 'image/png' })
const options = { access: 'public' as const, contentType: 'image/png', addRandomSuffix: true }
const body = (text: string) => new Response(text).body!
const form = 'mentor-approval-forms/student-1/12345678-1234-1234-1234-123456789abc/form.html'
const tokenFor = (overrides = {}) => createUploadToken({ pathname: form, validUntil: Date.now() + 1000, maximumSizeInBytes: 10, ...overrides })

describe('file storage in a local folder', () => {
  let dir: string
  beforeEach(async () => {
    vi.clearAllMocks()
    dir = await mkdtemp(path.join(tmpdir(), 'files-'))
    vi.stubEnv('FILE_STORAGE_DIR', dir)
    vi.stubEnv('NEXTAUTH_SECRET', 'test-secret')
  })
  afterEach(async () => {
    vi.unstubAllEnvs()
    await rm(dir, { recursive: true })
  })

  it('stores, serves and deletes a file without touching Vercel', async () => {
    const { url } = await put('profile-pictures/user-1.png', image(), options)
    expect(url).toMatch(/^\/api\/files\/profile-pictures\/user-1-[0-9a-f]{32}\.png$/)
    const response = await fileResponse(localPathname(url)!)
    expect(await response!.text()).toBe('photo')
    expect(response!.headers.get('content-type')).toBe('image/png')
    await del([url])
    expect(await fileResponse(localPathname(url)!)).toBeNull()
    expect(blob.put).not.toHaveBeenCalled()
    expect(blob.del).not.toHaveBeenCalled()
  })

  it('adds the extension a file is served by', async () => {
    const { url } = await put('rotation-forms/a/b', image(), { ...options, contentType: 'application/pdf' })
    expect((await fileResponse(localPathname(url)!))!.headers.get('content-type')).toBe('application/pdf')
  })

  it('copies a Vercel file under the same name, and only from Vercel', async () => {
    const fetchMock = vi.fn(async () => new Response('scan', { headers: { 'content-type': 'application/pdf' } }))
    vi.stubGlobal('fetch', fetchMock)
    const url = 'https://store.public.blob.vercel-storage.com/rotation-forms/a/b-Xy1?download=1'
    expect(await importFile(url)).toBe('/api/files/rotation-forms/a/b-Xy1.pdf')
    expect(await importFile(url)).toBe('/api/files/rotation-forms/a/b-Xy1.pdf') // rerun
    expect(await (await fileResponse('rotation-forms/a/b-Xy1.pdf'))!.text()).toBe('scan')
    await expect(importFile('https://example.com/a/b.pdf')).rejects.toThrow('Not a Vercel Blob link')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })

  it('stores a form whose name has no extension', async () => {
    const { url } = await put('mentor-approval-forms/a/b/form', image(), { ...options, contentType: 'application/octet-stream' })
    expect(url).toMatch(/form-[0-9a-f]{32}$/)
  })

  it('ignores links to the old Vercel files', async () => {
    await del('https://store.public.blob.vercel-storage.com/slips/a.png')
    expect(blob.del).not.toHaveBeenCalled()
  })

  it.each(['../secret', 'slips/../../secret', 'slips//a', '/etc/passwd', 'slips/.hidden', 'slips/a\0b', 'slips', 'slips/a%2f..'])(
    'never leaves the storage folder: %s', async pathname => {
      expect(await fileResponse(pathname)).toBeNull()
      await expect(head(pathname)).rejects.toThrow()
      await del(`/api/files/${pathname}`)
    })

  it('accepts a browser upload once, as a download', async () => {
    const token = await tokenFor()
    expect(await saveBrowserUpload(form, token, body('<b>hi'))).toBe(true)
    expect(await head(form)).toMatchObject({ size: 5, contentType: 'application/octet-stream' })
    expect((await fileResponse(form))!.headers.get('content-disposition')).toBe('attachment; filename="form.html"')
    await expect(saveBrowserUpload(form, token, body('other'))).rejects.toThrow()
    expect((await head(form)).size).toBe(5)
  })

  it('refuses a token that is altered, expired, or for another file', async () => {
    const token = await tokenFor()
    expect(await saveBrowserUpload(form.replace('student-1', 'student-2'), token, body('x'))).toBe(false)
    expect(await saveBrowserUpload(form, `${token}x`, body('x'))).toBe(false)
    expect(await saveBrowserUpload(form, 'local:e30', body('x'))).toBe(false)
    expect(await saveBrowserUpload(form, await tokenFor({ validUntil: Date.now() - 1 }), body('x'))).toBe(false)
  })

  it('leaves nothing behind when an upload is too large', async () => {
    await expect(saveBrowserUpload(form, await tokenFor(), body('more than ten bytes'))).rejects.toThrow(FileTooLargeError)
    expect(await readdir(path.dirname(path.join(dir, form)))).toEqual([])
  })
})

it('uses Vercel Blob when no folder is set', async () => {
  vi.stubEnv('FILE_STORAGE_DIR', '')
  await put('profile-pictures/a.png', image(), options)
  await del('https://example.com/a.png')
  expect(blob.put).toHaveBeenCalledOnce()
  expect(blob.del).toHaveBeenCalledOnce()
  vi.unstubAllEnvs()
})
