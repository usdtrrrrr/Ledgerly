// lib/partial-key-recovery/template-sync.ts — Client helpers syncing Partial Key Recovery templates via server route and migrating legacy local cache
import { clearLegacyLocalTemplates, readLegacyLocalTemplates } from '../history/history-storage'
import type { RecoveryHistoryRecord } from '../history/history-types'
import type { KeyGranularity } from '../recovery-types'

const BASE_PATH = '/api/secrets/recovery-templates'

export interface RemoteRecoveryTemplate {
  readonly runId: string
  readonly templateSignature: string
  readonly rawTemplate: string
  readonly granularity: KeyGranularity
  readonly updatedAt: string
}

export const saveRemoteRecoveryTemplate = async (input: {
  readonly runId: string
  readonly rawTemplate: string
  readonly granularity: KeyGranularity
}): Promise<boolean> => {
  if (!input.runId.trim() || !input.rawTemplate.trim()) return false
  try {
    const res = await fetch(`${BASE_PATH}/${encodeURIComponent(input.runId.trim())}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawTemplate: input.rawTemplate.trim(), granularity: input.granularity }),
    })
    return res.ok
  } catch {
    return false
  }
}

export const fetchRemoteRecoveryTemplate = async (
  runId: string,
): Promise<RemoteRecoveryTemplate | null> => {
  if (!runId.trim()) return null
  try {
    const res = await fetch(`${BASE_PATH}/${encodeURIComponent(runId.trim())}`, {
      method: 'GET',
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data: unknown = await res.json().catch(() => null)
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    const map = new Map<string, unknown>(Object.entries(data))
    const rawTemplate = map.get('rawTemplate')
    const templateSignature = map.get('templateSignature')
    const granularity = map.get('granularity')
    const updatedAt = map.get('updatedAt')
    if (
      typeof rawTemplate !== 'string' ||
      typeof templateSignature !== 'string' ||
      (granularity !== 'nibble' && granularity !== 'byte')
    ) {
      return null
    }
    return {
      runId: runId.trim(),
      rawTemplate,
      templateSignature,
      granularity,
      updatedAt: typeof updatedAt === 'string' ? updatedAt : '',
    }
  } catch {
    return null
  }
}

export const migrateLegacyLocalTemplates = async (
  runs: readonly RecoveryHistoryRecord[],
): Promise<{ uploaded: number; cleared: boolean }> => {
  const legacy = readLegacyLocalTemplates()
  const entries = Object.entries(legacy)
  if (entries.length === 0) return { uploaded: 0, cleared: false }
  let uploaded = 0
  let allOk = true
  for (const [sig, entry] of entries) {
    const matchingRuns = runs.filter((r) => r.templateSignature.toLowerCase() === sig.toLowerCase())
    if (matchingRuns.length === 0) continue
    for (const run of matchingRuns) {
      const ok = await saveRemoteRecoveryTemplate({
        runId: run.id,
        rawTemplate: entry.rawTemplate,
        granularity: run.granularity,
      })
      if (ok) uploaded += 1
      else allOk = false
    }
  }
  if (allOk) {
    clearLegacyLocalTemplates()
    return { uploaded, cleared: true }
  }
  return { uploaded, cleared: false }
}
