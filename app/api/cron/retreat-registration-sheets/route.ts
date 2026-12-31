import { NextResponse } from 'next/server'
import { syncRetreatRegistrationsToSheets } from '@/lib/retreat-registration-sheets'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    return NextResponse.json(await syncRetreatRegistrationsToSheets())
  } catch (error) {
    console.error('Retreat Sheets reconciliation failed', error instanceof Error ? error.name : 'Unknown error')
    return NextResponse.json({ error: 'Retreat Sheets reconciliation failed' }, { status: 502 })
  }
}
