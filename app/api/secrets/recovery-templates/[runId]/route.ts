// app/api/secrets/recovery-templates/[runId]/route.ts — Authenticated, rate-limited single-record Partial Key Recovery template endpoint
import { NextRequest, NextResponse } from 'next/server'
import { verifyCsrfOrigin } from '@/lib/auth/cookie-policy'
import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
import { deleteRecoveryTemplateByRunId, findRecoveryTemplateByRunId, upsertRecoveryTemplate } from '@/lib/db/recovery-templates-db'
import { computeTemplateSignature, parseKeyTemplate } from '@/lib/partial-key-recovery'

export const dynamic = 'force-dynamic'

const RUN_ID_RE = /^[a-zA-Z0-9._-]{1,80}$/
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' }

export interface RecoveryTemplateRouteContext {
  params: Promise<{ runId: string }>
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === 'object' && !Array.isArray(v))

const parseRunId = async (context: RecoveryTemplateRouteContext): Promise<string | null> => {
  const clean = (await context.params).runId.trim()
  return RUN_ID_RE.test(clean) ? clean : null
}

const saveHandler = async (req: NextRequest, context: RecoveryTemplateRouteContext): Promise<NextResponse> => {
  try {
    const csrf = verifyCsrfOrigin(req)
    if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403, headers: NO_STORE_HEADERS })
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 60)
    if (rateLimit !== 'allowed') return createRateLimitRejectionResponse(rateLimit, { headers: NO_STORE_HEADERS })
    const runId = await parseRunId(context)
    if (!runId) return NextResponse.json({ error: 'Invalid runId' }, { status: 400, headers: NO_STORE_HEADERS })
    const body: unknown = await req.json().catch(() => null)
    if (!isRecord(body) || typeof body.rawTemplate !== 'string') {
      return NextResponse.json({ error: 'Invalid template payload' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const granularity = body.granularity === 'byte' ? 'byte' : body.granularity === 'nibble' ? 'nibble' : null
    if (!granularity) return NextResponse.json({ error: 'Invalid granularity' }, { status: 400, headers: NO_STORE_HEADERS })
    const parsed = parseKeyTemplate(body.rawTemplate, granularity)
    if (!parsed.isValid) {
      return NextResponse.json({ error: parsed.error ?? 'Invalid template format' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const templateSignature = computeTemplateSignature(parsed.normalizedTemplate, granularity)
    await upsertRecoveryTemplate({
      userId: auth.ctx.userId,
      runId,
      templateSignature,
      rawTemplate: parsed.normalizedTemplate,
      granularity,
    })
    return NextResponse.json({ ok: true, runId, templateSignature, granularity }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ error: 'Failed to save recovery template' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function GET(req: NextRequest, context: RecoveryTemplateRouteContext): Promise<NextResponse> {
  try {
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 60)
    if (rateLimit !== 'allowed') return createRateLimitRejectionResponse(rateLimit, { headers: NO_STORE_HEADERS })
    const runId = await parseRunId(context)
    if (!runId) return NextResponse.json({ error: 'Invalid runId' }, { status: 400, headers: NO_STORE_HEADERS })
    const doc = await findRecoveryTemplateByRunId(auth.ctx.userId, runId)
    if (!doc) return NextResponse.json({ error: 'Template not found' }, { status: 404, headers: NO_STORE_HEADERS })
    return NextResponse.json(
      { runId: doc.runId, templateSignature: doc.templateSignature, rawTemplate: doc.rawTemplate, granularity: doc.granularity, updatedAt: doc.updatedAt },
      { headers: NO_STORE_HEADERS },
    )
  } catch {
    return NextResponse.json({ error: 'Failed to retrieve recovery template' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export const PUT = saveHandler
export const POST = saveHandler

export async function DELETE(req: NextRequest, context: RecoveryTemplateRouteContext): Promise<NextResponse> {
  try {
    const csrf = verifyCsrfOrigin(req)
    if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403, headers: NO_STORE_HEADERS })
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const runId = await parseRunId(context)
    if (!runId) return NextResponse.json({ error: 'Invalid runId' }, { status: 400, headers: NO_STORE_HEADERS })
    await deleteRecoveryTemplateByRunId(auth.ctx.userId, runId)
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ error: 'Failed to delete recovery template' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
