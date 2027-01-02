import { sign } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { defaultRetreatAttendeeRole, retreatSlipPath } from '@/lib/retreat-registration'

const tokenUrl = 'https://oauth2.googleapis.com/token'
const registrationsTab = 'Registrations'
const rosterHeaders = [
  'Registered at (UTC)', 'Full name', 'Email', 'Phone Number', 'Signed permission slip',
  'Shirt Size', 'Sweater/Crewneck Size', 'Column 14', 'Paid', 'Amount', 'Who', 'How',
  'Cabin assignment', 'Servant/Student', 'Attendance', 'Retreat',
]

async function getAccessToken(credentialsJson: string) {
  const credentials = JSON.parse(credentialsJson) as { client_email?: unknown; private_key?: unknown }
  if (typeof credentials.client_email !== 'string' || typeof credentials.private_key !== 'string') {
    throw new Error('Invalid retreat Sheets service account credentials')
  }

  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: credentials.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: tokenUrl,
    iat: now,
    exp: now + 3600,
  }
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const unsigned = `${header}.${payload}`
  const signature = sign('RSA-SHA256', Buffer.from(unsigned), credentials.private_key).toString('base64url')
  const response = await fetch(tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Retreat Sheets authentication failed (HTTP ${response.status})`)
  const { access_token: token } = await response.json() as { access_token?: string }
  if (!token) throw new Error('Google did not return a retreat Sheets access token')
  return token
}

export async function syncRetreatRegistrationsToSheets() {
  const spreadsheetId = process.env.RETREAT_REGISTRATION_SPREADSHEET_ID
  const credentials = process.env.RETREAT_SHEETS_SERVICE_ACCOUNT_JSON
  if (!spreadsheetId && !credentials) return { synced: false }
  if (!spreadsheetId || !credentials) throw new Error('Incomplete retreat Sheets configuration')

  const token = await getAccessToken(credentials)
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`

  return prisma.$transaction(async (tx) => {
    // Serializing snapshots prevents a slower request from restoring an older roster.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(710231002)`
    const [registrations, metadata] = await Promise.all([
      tx.retreatRegistration.findMany({
        orderBy: [{ registeredAt: 'asc' }, { retreatKey: 'asc' }, { id: 'asc' }],
        select: {
          retreatKey: true, userId: true, guestEmail: true, registeredAt: true, fullName: true, phone: true, shirtSize: true, crewneckSize: true,
          permissionSlipContentType: true, trackingCheckbox: true, paid: true, paymentAmount: true,
          paymentReceivedBy: true, paymentMethod: true, cabinAssignment: true, attendeeRole: true, attended: true,
          user: { select: { name: true, email: true, role: true } },
          retreat: { select: { title: true, startsOn: true } },
        },
      }),
      fetch(`${url}?fields=sheets(properties(sheetId,title,gridProperties(rowCount)))`, {
        headers,
        signal: AbortSignal.timeout(5000),
      }),
    ])
    if (!metadata.ok) throw new Error(`Retreat Sheets tab lookup failed (HTTP ${metadata.status})`)
    const { sheets } = await metadata.json() as {
      sheets?: { properties: { sheetId: number; title: string; gridProperties?: { rowCount: number } } }[]
    }
    const tab = sheets?.find(({ properties }) => properties.title === registrationsTab)?.properties
    if (!tab?.gridProperties) throw new Error('Retreat spreadsheet is missing the Registrations grid')

    const appUrl = process.env.APP_URL || process.env.NEXTAUTH_URL
    const values = [
      rosterHeaders,
      ...registrations.map((entry) => [
        entry.registeredAt.toISOString(), entry.fullName || entry.user?.name, entry.user?.email || entry.guestEmail,
        entry.phone, entry.userId && entry.permissionSlipContentType && appUrl ? new URL(retreatSlipPath(entry.retreatKey, entry.userId), appUrl).href : null,
        entry.shirtSize, entry.crewneckSize, entry.trackingCheckbox, entry.paid, entry.paymentAmount?.toNumber(),
        entry.paymentReceivedBy, entry.paymentMethod, entry.cabinAssignment,
        entry.attendeeRole || defaultRetreatAttendeeRole(entry.user?.role ?? 'SERVANT'), entry.attended,
        entry.retreat.startsOn
          ? `${entry.retreat.title} (${entry.retreat.startsOn.toISOString().slice(0, 10)})`
          : entry.retreat.title,
      ]),
    ]
    const rows = values.map((row) => ({
      values: row.map((value) => {
        if (value === null || value === undefined) return {}
        if (typeof value === 'boolean') return { userEnteredValue: { boolValue: value } }
        if (typeof value === 'number') return { userEnteredValue: { numberValue: value } }
        return { userEnteredValue: { stringValue: value } }
      }),
    }))
    const additionalRows = rows.length - tab.gridProperties.rowCount
    const response = await fetch(`${url}:batchUpdate`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        requests: [
          ...(additionalRows > 0 ? [{
            appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: additionalRows },
          }] : []),
          {
            updateCells: {
              range: { sheetId: tab.sheetId, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: rosterHeaders.length },
              rows,
              fields: 'userEnteredValue',
            },
          },
        ],
      }),
    })
    if (!response.ok) throw new Error(`Retreat Sheets roster write failed (HTTP ${response.status})`)
    return { synced: true, registrations: registrations.length }
  }, { timeout: 20000 })
}

export async function scheduleRetreatSheetSync() {
  try {
    await syncRetreatRegistrationsToSheets()
  } catch (error) {
    console.error('Retreat Sheets sync failed', error instanceof Error ? error.name : 'Unknown error')
  }
}
