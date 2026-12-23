// app/api/market/route.ts — Shared 20-pair USDT spot market snapshot endpoint with Binance + CoinGecko fallback
import { NextRequest, NextResponse } from 'next/server'
import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
import { BINANCE_ENDPOINT_WEIGHTS, getMarketSnapshotShared } from '@/lib/market-proxy'

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const payload = await getMarketSnapshotShared()
    return NextResponse.json(payload)
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        source: 'stale-cache',
        stale: true,
        updatedAt: new Date().toISOString(),
        usedWeight1m: 0,
        endpointWeights: BINANCE_ENDPOINT_WEIGHTS,
        coins: [],
        error: err instanceof Error ? err.message : 'Market data temporarily unavailable',
      },
      { status: 502 },
    )
  }
}
