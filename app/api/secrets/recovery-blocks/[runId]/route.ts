// app/api/secrets/recovery-blocks/[runId]/route.ts — Authenticated, rate-limited atomic 2^22-key block claim/done/release route
import { NextRequest, NextResponse } from 'next/server'
import { verifyCsrfOrigin } from '@/lib/auth/cookie-policy'
import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
import {
  claimNextFreeBlock, deleteRecoveryBlocksByRunId, getRecoveryBlockCounts,
  markRecoveryBlockDone, RECOVERY_BLOCK_SIZE, releaseRecoveryBlock,
} from '@/lib/db/recovery-blocks-db'

export const dynamic = 'force-dynamic'

const RUN_ID_RE = /^[a-zA-Z0-9._-]{1,80}$/
const CLIENT_ID_RE = /^[a-zA-Z0-9._:-]{1,80}$/
const BIGINT_RE = /^[0-9]{1,80}$/
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' }

export interface RecoveryBlockRouteContext { params: Promise<{ runId: string }> }
const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v))
const parseRunId = async (c: RecoveryBlockRouteContext): Promise<string | null> => {
  const clean = (await c.params).runId.trim()
  return RUN_ID_RE.test(clean) ? clean : null
}
const parseBlockIndex = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null)
const parseClientId = (v: unknown): string | null => (typeof v === 'string' && CLIENT_ID_RE.test(v.trim()) ? v.trim() : null)

export async function GET(req: NextRequest, context: RecoveryBlockRouteContext): Promise<NextResponse> {
  try {
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 120)
    if (rateLimit !== 'allowed') return createRateLimitRejectionResponse(rateLimit, { headers: NO_STORE_HEADERS })
    const runId = await parseRunId(context)
    if (!runId) return NextResponse.json({ error: 'Invalid runId' }, { status: 400, headers: NO_STORE_HEADERS })
    const counts = await getRecoveryBlockCounts(auth.ctx.userId, runId)
    return NextResponse.json({ runId, blockSize: RECOVERY_BLOCK_SIZE.toString(), counts }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ error: 'Failed to load recovery block counts' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function POST(req: NextRequest, context: RecoveryBlockRouteContext): Promise<NextResponse> {
  try {
    const csrf = verifyCsrfOrigin(req)
    if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403, headers: NO_STORE_HEADERS })
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 180)
    if (rateLimit !== 'allowed') return createRateLimitRejectionResponse(rateLimit, { headers: NO_STORE_HEADERS })
    const runId = await parseRunId(context)
    if (!runId) return NextResponse.json({ error: 'Invalid runId' }, { status: 400, headers: NO_STORE_HEADERS })
    const body: unknown = await req.json().catch(() => null)
    if (!isRecord(body) || typeof body.action !== 'string') {
      return NextResponse.json({ error: 'Invalid block action payload' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const clientId = parseClientId(body.claimedBy)
    if (body.action === 'claim-next-free-block') {
      const totalRaw = typeof body.totalCombinations === 'string' ? body.totalCombinations.trim() : ''
      if (!clientId || !BIGINT_RE.test(totalRaw)) {
        return NextResponse.json({ error: 'Invalid claimedBy or totalCombinations' }, { status: 400, headers: NO_STORE_HEADERS })
      }
      const res = await claimNextFreeBlock({ userId: auth.ctx.userId, runId, claimedBy: clientId, totalCombinations: BigInt(totalRaw) })
      return NextResponse.json({ ok: true, runId, blockSize: RECOVERY_BLOCK_SIZE.toString(), ...res }, { headers: NO_STORE_HEADERS })
    }
    const blockIndex = parseBlockIndex(body.blockIndex)
    if (blockIndex === null) return NextResponse.json({ error: 'Invalid blockIndex' }, { status: 400, headers: NO_STORE_HEADERS })
    if (body.action === 'mark-done') {
      const updated = await markRecoveryBlockDone(auth.ctx.userId, runId, blockIndex, clientId ?? undefined)
      return NextResponse.json({ ok: updated, runId, blockIndex, status: 'done' }, { status: updated ? 200 : 404, headers: NO_STORE_HEADERS })
    }
    if (body.action === 'release') {
      const updated = await releaseRecoveryBlock(auth.ctx.userId, runId, blockIndex, clientId ?? undefined)
      return NextResponse.json({ ok: updated, runId, blockIndex, status: 'free' }, { status: updated ? 200 : 404, headers: NO_STORE_HEADERS })
    }
    return NextResponse.json({ error: 'Unsupported action' }, { status: 400, headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ error: 'Failed to update recovery block' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function DELETE(req: NextRequest, context: RecoveryBlockRouteContext): Promise<NextResponse> {
  try {
    const csrf = verifyCsrfOrigin(req)
    if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403, headers: NO_STORE_HEADERS })
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const runId = await parseRunId(context)
    if (!runId) return NextResponse.json({ error: 'Invalid runId' }, { status: 400, headers: NO_STORE_HEADERS })
    await deleteRecoveryBlocksByRunId(auth.ctx.userId, runId)
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ error: 'Failed to delete recovery blocks' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
