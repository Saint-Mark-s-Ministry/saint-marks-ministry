// @vitest-environment node
import { generateKeyPairSync } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { syncRetreatRegistrationsToSheets } from '@/lib/retreat-registration-sheets'

const { tx } = vi.hoisted(() => ({
  tx: {
    $queryRaw: vi.fn(),
    retreatRegistration: { findMany: vi.fn() },
  },
}))

vi.mock('@/lib/prisma', () => ({
  prisma: { $transaction: (run: (transaction: typeof tx) => unknown) => run(tx) },
}))

describe('retreat registration Sheets sync', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('keeps the sync off when the destination and credentials are absent', async () => {
    vi.stubEnv('RETREAT_REGISTRATION_SPREADSHEET_ID', '')
    vi.stubEnv('RETREAT_SHEETS_SERVICE_ACCOUNT_JSON', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    expect(await syncRetreatRegistrationsToSheets()).toEqual({ synced: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('replaces only the roster values with a repeatable snapshot of literal strings', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    vi.stubEnv('RETREAT_REGISTRATION_SPREADSHEET_ID', 'sample-sheet')
    vi.stubEnv('RETREAT_SHEETS_SERVICE_ACCOUNT_JSON', JSON.stringify({
      client_email: 'account@example.test',
      private_key: privateKey.export({ format: 'pem', type: 'pkcs8' }),
    }))

    vi.stubEnv('APP_URL', 'https://portal.example.test')
    tx.retreatRegistration.findMany.mockResolvedValue([{
      retreatKey: 'spring-retreat',
      retreat: { title: 'Spring retreat', startsOn: new Date('2027-03-12T00:00:00Z') },
      userId: 'student-1',
      registeredAt: new Date('2026-12-27T04:00:00Z'),
      fullName: '=example',
      phone: '555-123-4567',
      permissionSlipContentType: 'application/pdf',
      shirtSize: 'S',
      crewneckSize: 'M',
      trackingCheckbox: false,
      paid: 'Yes',
      paymentAmount: { toNumber: () => 140.50 },
      paymentReceivedBy: 'Treasurer',
      paymentMethod: 'Cash',
      cabinAssignment: 'A',
      attended: true,
      user: { name: 'Portal Name', role: 'STUDENT', email: 'attendee@example.test' },
    }])
    let rowCount = 1
    const fetchMock = vi.fn(async (url: string, options: RequestInit) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        expect(options.body).toBeInstanceOf(URLSearchParams)
        return Response.json({ access_token: 'sample-token' })
      }
      if (url.includes('?fields=')) {
        return Response.json({
          sheets: [{ properties: { title: 'Registrations', sheetId: 42, gridProperties: { rowCount } } }],
        })
      }
      expect(url).toBe('https://sheets.googleapis.com/v4/spreadsheets/sample-sheet:batchUpdate')
      expect(options.headers).toMatchObject({ authorization: 'Bearer sample-token' })
      rowCount = 2
      return Response.json({})
    })
    vi.stubGlobal('fetch', fetchMock)

    const expectedResult = { synced: true, registrations: 1 }
    expect(await syncRetreatRegistrationsToSheets()).toEqual(expectedResult)
    expect(await syncRetreatRegistrationsToSheets()).toEqual(expectedResult)
    const writes = fetchMock.mock.calls
      .filter(([url]) => url.endsWith(':batchUpdate'))
      .map(([, options]) => JSON.parse(String(options.body)))
    expect(writes).toHaveLength(2)
    expect(writes[1].requests).toEqual(writes[0].requests.slice(1))
    expect(writes[0].requests).toEqual([
      { appendDimension: { sheetId: 42, dimension: 'ROWS', length: 1 } },
      {
        updateCells: {
          range: { sheetId: 42, startRowIndex: 0, startColumnIndex: 0, endColumnIndex: 16 },
          fields: 'userEnteredValue',
          rows: [
            { values: [
              'Registered at (UTC)', 'Full name', 'Email', 'Phone Number', 'Signed permission slip',
              'Shirt Size', 'Sweater/Crewneck Size', 'Column 14', 'Paid', 'Amount', 'Who', 'How',
              'Cabin assignment', 'Servant/Student', 'Attendance', 'Retreat',
            ].map(stringValue => ({ userEnteredValue: { stringValue } })) },
            { values: [
              '2026-12-27T04:00:00.000Z', '=example', 'attendee@example.test', '555-123-4567',
              'https://portal.example.test/api/retreat-registration/permission-slip?retreatKey=spring-retreat&userId=student-1',
              'S', 'M', false, 'Yes', 140.50, 'Treasurer', 'Cash', 'A', 'Student', true, 'Spring retreat (2027-03-12)',
            ].map(value => ({
              userEnteredValue: typeof value === 'boolean' ? { boolValue: value }
                : typeof value === 'number' ? { numberValue: value } : { stringValue: value },
            })) },
          ],
        },
      },
    ])
  })
})
