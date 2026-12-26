// app/api/vanity/progress/route.ts — Lightweight authenticated cumulative Vanity key-count log endpoint (never touches secrets or block claims)
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyCsrfOrigin } from '@/lib/auth/cookie-policy'
import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
import { getVanityProgressSummary, recordVanityProgressDelta } from '@/lib/db/vanity-progress-log-db'
import { buildVanityPresetUserScope } from '@/lib/vanity-preset-db-helpers'

export const dynamic = 'force-dynamic'

const ID_RE = /^[a-zA-Z0-9._-]{1,80}$/
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' }

const postProgressSchema = z.object({
  runId: z.string().trim().regex(ID_RE),
  sessionId: z.string().trim().regex(ID_RE),
  deltaKeys: z.number().int().min(1).max(100_000_000_000),
  mode: z.enum(['raw-key', 'seed-12', 'base58']).optional(),
})

const parseOptionalId = (raw: string | null): string | undefined => {
  const clean = raw?.trim() ?? ''
  return clean && ID_RE.test(clean) ? clean : undefined
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 120)
    if (rateLimit !== 'allowed') return createRateLimitRejectionResponse(rateLimit, { headers: NO_STORE_HEADERS })

    const scope = buildVanityPresetUserScope(req, auth.ctx.userId)
    const sessionId = parseOptionalId(req.nextUrl.searchParams.get('sessionId'))
    const runId = parseOptionalId(req.nextUrl.searchParams.get('runId'))
    const summary = await getVanityProgressSummary({ readUserIds: scope.readUserIds, sessionId, runId })
    return NextResponse.json({ ok: true, ...summary }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json(
      { ok: false, sessionKeys: 0, allTimeKeys: 0, runKeys: 0, runCount: 0 },
      { status: 503, headers: NO_STORE_HEADERS },
    )
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const csrf = verifyCsrfOrigin(req)
    if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403, headers: NO_STORE_HEADERS })
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 180)
    if (rateLimit !== 'allowed') return createRateLimitRejectionResponse(rateLimit, { headers: NO_STORE_HEADERS })

    const rawBody: unknown = await req.json().catch(() => null)
    const parsed = postProgressSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid vanity progress payload' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const scope = buildVanityPresetUserScope(req, auth.ctx.userId)
    await recordVanityProgressDelta({
      userId: scope.writeUserId,
      runId: parsed.data.runId,
      sessionId: parsed.data.sessionId,
      deltaKeys: parsed.data.deltaKeys,
      mode: parsed.data.mode,
    })
    const summary = await getVanityProgressSummary({
      readUserIds: scope.readUserIds,
      sessionId: parsed.data.sessionId,
      runId: parsed.data.runId,
    })
    return NextResponse.json({ ok: true, ...summary }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ ok: false, error: 'Vanity progress log unavailable' }, { status: 503, headers: NO_STORE_HEADERS })
  }
}
