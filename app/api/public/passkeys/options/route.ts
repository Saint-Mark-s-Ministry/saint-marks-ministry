import { NextRequest } from 'next/server'
import { clientIp } from '@/lib/client-ip'
import { authenticationOptions, limitPasskeyRequests } from '@/lib/passkeys'
import { challengeResponse, passkeyApiError, passkeyBody } from '@/lib/passkey-api'

export async function POST(req: NextRequest) {
  try {
    await passkeyBody(req)
    // The address comes from the host, not the visitor. Do not accept a client-supplied email
    // or return account-specific credential lists from this public endpoint.
    const ip = clientIp(req.headers)
    await limitPasskeyRequests(`options:${ip}`)
    const { options, token } = await authenticationOptions()
    return challengeResponse(options, token, 'authenticate')
  } catch (error) { return passkeyApiError(error) }
}
