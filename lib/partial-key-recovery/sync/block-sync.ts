// lib/partial-key-recovery/block-sync.ts — Client for dynamic 2^22-key recovery_blocks claiming with offline fallback
export const RECOVERY_BLOCK_SIZE = BigInt(1) << BigInt(22)

export interface RecoveryBlockRange {
  readonly blockIndex: number
  readonly startIndex: bigint
  readonly endIndex: bigint
}

export type RecoveryBlockClaimOutcome =
  | { readonly status: 'claimed'; readonly block: RecoveryBlockRange }
  | { readonly status: 'exhausted' }
  | { readonly status: 'unreachable' }

export interface RecoveryBlockClient {
  readonly runId: string
  readonly clientId: string
  readonly claimNextBlock: () => Promise<RecoveryBlockClaimOutcome>
  readonly markBlockDone: (blockIndex: number) => Promise<boolean>
  readonly releaseBlock: (blockIndex: number) => Promise<boolean>
}

export interface CreateRecoveryBlockClientOptions {
  readonly runId: string
  readonly clientId?: string
  readonly totalCombinations: bigint
  readonly baseUrl?: string
  readonly fetchImpl?: typeof fetch
}

const RUN_ID_RE = /^[a-zA-Z0-9._-]{1,80}$/
const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === 'object' && !Array.isArray(v))

const makeClientId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cli-${crypto.randomUUID().slice(0, 16)}`
  }
  return `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export const createRecoveryBlockClient = (
  options: CreateRecoveryBlockClientOptions,
): RecoveryBlockClient | null => {
  const cleanRunId = options.runId.trim()
  if (!RUN_ID_RE.test(cleanRunId) || options.totalCombinations <= BigInt(0)) return null
  const clientId = options.clientId?.trim() || makeClientId()
  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null)
  const endpoint = `${options.baseUrl ?? ''}/api/secrets/recovery-blocks/${encodeURIComponent(cleanRunId)}`

  const postAction = async (payload: Record<string, unknown>): Promise<Response | null> => {
    if (!fetchFn) return null
    try {
      const res = await fetchFn(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      return res
    } catch {
      return null
    }
  }

  return {
    runId: cleanRunId,
    clientId,
    claimNextBlock: async (): Promise<RecoveryBlockClaimOutcome> => {
      const res = await postAction({
        action: 'claim-next-free-block',
        claimedBy: clientId,
        totalCombinations: options.totalCombinations.toString(),
      })
      if (!res || !res.ok) return { status: 'unreachable' }
      const body: unknown = await res.json().catch(() => null)
      if (!isRecord(body)) return { status: 'unreachable' }
      if (body.exhausted === true || body.block === null) return { status: 'exhausted' }
      const b = body.block
      if (
        !isRecord(b) ||
        typeof b.blockIndex !== 'number' ||
        typeof b.startIndex !== 'string' ||
        typeof b.endIndex !== 'string'
      ) {
        return { status: 'unreachable' }
      }
      return {
        status: 'claimed',
        block: {
          blockIndex: b.blockIndex,
          startIndex: BigInt(b.startIndex),
          endIndex: BigInt(b.endIndex),
        },
      }
    },
    markBlockDone: async (blockIndex: number): Promise<boolean> => {
      const res = await postAction({ action: 'mark-done', blockIndex, claimedBy: clientId })
      return Boolean(res?.ok)
    },
    releaseBlock: async (blockIndex: number): Promise<boolean> => {
      const res = await postAction({ action: 'release', blockIndex, claimedBy: clientId })
      return Boolean(res?.ok)
    },
  }
}

export interface DynamicBlockTracker {
  readonly getActiveBlock: (slotIdx: number) => RecoveryBlockRange | null
  readonly claimForSlot: (slotIdx: number) => Promise<RecoveryBlockClaimOutcome>
  readonly markSlotDone: (slotIdx: number) => Promise<void>
  readonly releaseSlot: (slotIdx: number) => Promise<void>
  readonly releaseAll: () => Promise<void>
  readonly isOfflineFallback: () => boolean
  readonly markOfflineFallback: () => void
}

export const createDynamicBlockTracker = (client: RecoveryBlockClient): DynamicBlockTracker => {
  const active = new Map<number, RecoveryBlockRange>()
  let offlineFallback = false

  return {
    getActiveBlock: (slotIdx: number): RecoveryBlockRange | null => active.get(slotIdx) ?? null,
    claimForSlot: async (slotIdx: number): Promise<RecoveryBlockClaimOutcome> => {
      if (offlineFallback) return { status: 'unreachable' }
      const outcome = await client.claimNextBlock()
      if (outcome.status === 'claimed') active.set(slotIdx, outcome.block)
      else if (outcome.status === 'unreachable') offlineFallback = true
      return outcome
    },
    markSlotDone: async (slotIdx: number): Promise<void> => {
      const cur = active.get(slotIdx)
      if (!cur) return
      active.delete(slotIdx)
      await client.markBlockDone(cur.blockIndex)
    },
    releaseSlot: async (slotIdx: number): Promise<void> => {
      const cur = active.get(slotIdx)
      if (!cur) return
      active.delete(slotIdx)
      await client.releaseBlock(cur.blockIndex)
    },
    releaseAll: async (): Promise<void> => {
      const entries = Array.from(active.entries())
      active.clear()
      await Promise.all(entries.map(([, block]) => client.releaseBlock(block.blockIndex)))
    },
    isOfflineFallback: (): boolean => offlineFallback,
    markOfflineFallback: (): void => { offlineFallback = true },
  }
}
