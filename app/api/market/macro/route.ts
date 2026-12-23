// app/api/market/macro/route.ts — FRED macro series (FEDFUNDS, DFF) and BTC daily return correlations endpoint
import { NextRequest, NextResponse } from 'next/server'
import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
import { getMacroContextData } from '@/lib/macro-data'

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const auth = await authenticateSecretRoute(req)
    if (!auth.success) return auth.response
    const data = await getMacroContextData()
    return NextResponse.json(data)
  } catch {
    return NextResponse.json(
      {
        updatedAt: new Date().toISOString(),
        disclaimer: 'historical correlation, not predictive, and can break down without warning',
        apiTermsNote: 'Macro series temporarily unavailable.',
        series: [],
      },
      { status: 200 },
    )
  }
}
