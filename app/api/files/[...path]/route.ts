import { NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { requireAuth } from '@/lib/auth-helpers'
import { canOpenFile } from '@/lib/file-access'
import { FileTooLargeError, fileResponse, localFilesEnabled, saveBrowserUpload } from '@/lib/file-storage'

type Context = { params: Promise<{ path: string[] }> }
const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 })

// GET /api/files/... - A stored file, for people allowed to see it
export async function GET(_request: Request, { params }: Context) {
  try {
    if (!localFilesEnabled()) return notFound()
    const user = await requireAuth()
    const pathname = (await params).path.join('/')
    if (!await canOpenFile(user, pathname)) return notFound()
    return await fileResponse(pathname) ?? notFound()
  } catch (error: unknown) {
    return handleApiError(error)
  }
}

// PUT /api/files/... - A browser upload started by a `prepare` request
export async function PUT(request: Request, { params }: Context) {
  try {
    if (!localFilesEnabled()) return notFound()
    await requireAuth()
    const token = request.headers.get('x-upload-token') ?? ''
    const pathname = (await params).path.join('/')
    if (!request.body || !await saveBrowserUpload(pathname, token, request.body)) {
      return NextResponse.json({ error: 'Invalid upload' }, { status: 403 })
    }
    return NextResponse.json({ pathname }, { status: 201 })
  } catch (error: unknown) {
    if (error instanceof FileTooLargeError) return NextResponse.json({ error: 'File is too large' }, { status: 413 })
    return handleApiError(error)
  }
}
