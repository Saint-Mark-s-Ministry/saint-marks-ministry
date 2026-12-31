import { utils, write } from '@e965/xlsx'
import { NextResponse } from 'next/server'
import { handleApiError } from '@/lib/api-utils'
import { prisma } from '@/lib/prisma'
import { getRetreatViewer } from '@/lib/retreat-registration-access'
import { getRetreatRoster } from '@/lib/retreat-roster'
import { cellText, columns } from '@/lib/retreat-roster-columns'

export async function GET(request: Request) {
  try {
    const viewer = await getRetreatViewer()
    if ('error' in viewer) return NextResponse.json({ error: viewer.error }, { status: viewer.status })
    if (!viewer.canManageRoster || viewer.readOnly) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const retreatKey = new URL(request.url).searchParams.get('retreatKey')
    if (!retreatKey) return NextResponse.json({ error: 'Choose a retreat.' }, { status: 400 })
    const retreat = await prisma.retreat.findUnique({ where: { id: retreatKey }, select: { title: true } })
    if (!retreat) return NextResponse.json({ error: 'Retreat not found.' }, { status: 404 })

    const attendees = await getRetreatRoster(retreatKey)
    const rows = attendees.map(attendee => columns.map(([column]) => {
      if (column === 'paymentAmount') return attendee.paymentAmount ? Number(attendee.paymentAmount) : null
      if (column === 'registeredAt') return new Date(attendee.registeredAt)
      return cellText(attendee, column)
    }))
    const sheet = utils.aoa_to_sheet([columns.map(([, label]) => label), ...rows], {
      UTC: true,
      dateNF: 'yyyy-mm-dd hh:mm',
    })
    sheet['!autofilter'] = { ref: `A1:${utils.encode_col(columns.length - 1)}${rows.length + 1}` }
    sheet['!cols'] = columns.map(([column, label], index) => {
      const width = rows.reduce((max, row) => Math.max(max, String(row[index] ?? '').length), label.length)
      return { wch: column === 'registeredAt' ? 22 : Math.min(48, width + 4) }
    })
    const workbook = utils.book_new()
    utils.book_append_sheet(workbook, sheet, 'Registrations')
    const bytes: ArrayBuffer = write(workbook, { type: 'array', bookType: 'xlsx', compression: true })
    const name = retreat.title.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, '') || 'retreat'
    return new Response(bytes, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${name}-registrations.xlsx"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error: unknown) {
    return handleApiError(error)
  }
}
