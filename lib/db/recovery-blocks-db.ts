// lib/db/recovery-blocks-db.ts — MongoDB recovery_blocks collection (2^22-key blocks) with atomic race-free claim/done/release
import type { Collection, Db } from 'mongodb'
import { getMongoDb } from './mongo'
import { nowVietnamIsoString } from '../time-vn'

export const RECOVERY_BLOCK_SIZE = BigInt(1) << BigInt(22)
export type RecoveryBlockStatus = 'free' | 'claimed' | 'done'

export interface RecoveryBlockDocument {
  readonly runId: string
  readonly userId: string
  readonly blockIndex: number
  readonly startIndex: string
  readonly endIndex: string
  readonly status: RecoveryBlockStatus
  readonly claimedBy: string | null
  readonly claimedAt: string | null
  readonly completedAt: string | null
  readonly updatedAt: string
}

export interface RecoveryBlockCounts {
  readonly free: number
  readonly claimed: number
  readonly done: number
  readonly totalAllocated: number
}

export interface RecoveryBlockClaimResult {
  readonly block: RecoveryBlockDocument | null
  readonly exhausted: boolean
}

export interface RecoveryBlockCollectionLike {
  createIndex: (spec: Record<string, 1 | -1>, opts?: Record<string, unknown>) => Promise<unknown>
  findOneAndUpdate: (
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    opts: Record<string, unknown>,
  ) => Promise<RecoveryBlockDocument | null>
  findOne: (filter: Record<string, unknown>, opts?: Record<string, unknown>) => Promise<RecoveryBlockDocument | null>
  insertOne: (doc: RecoveryBlockDocument) => Promise<unknown>
  updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<{ matchedCount: number; modifiedCount: number }>
  countDocuments: (filter: Record<string, unknown>) => Promise<number>
  deleteMany: (filter: Record<string, unknown>) => Promise<{ deletedCount?: number }>
}

interface BlockIndexCache { ensured: boolean }
declare global {
  var __ledgerlyRecoveryBlockIdx: BlockIndexCache | undefined
}
const idxCache: BlockIndexCache = globalThis.__ledgerlyRecoveryBlockIdx ?? { ensured: false }
globalThis.__ledgerlyRecoveryBlockIdx = idxCache

const isDuplicateKeyError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false
  const code = Reflect.get(err, 'code')
  return code === 11000
}

const stripId = (doc: RecoveryBlockDocument): RecoveryBlockDocument => ({
  runId: doc.runId,
  userId: doc.userId,
  blockIndex: doc.blockIndex,
  startIndex: doc.startIndex,
  endIndex: doc.endIndex,
  status: doc.status,
  claimedBy: doc.claimedBy,
  claimedAt: doc.claimedAt,
  completedAt: doc.completedAt,
  updatedAt: doc.updatedAt,
})

export const getRecoveryBlocksCollection = async (): Promise<Collection<RecoveryBlockDocument>> => {
  const db: Db = await getMongoDb()
  const col = db.collection<RecoveryBlockDocument>('recovery_blocks')
  if (!idxCache.ensured) {
    try {
      await Promise.all([
        col.createIndex({ runId: 1, blockIndex: 1 }, { unique: true, name: 'idx_recovery_blocks_runId_blockIndex_unique' }),
        col.createIndex({ runId: 1, status: 1 }, { name: 'idx_recovery_blocks_runId_status' }),
      ])
      idxCache.ensured = true
    } catch {}
  }
  return col
}

export const createRecoveryBlocksService = (
  col: RecoveryBlockCollectionLike,
  nowFn: () => string = nowVietnamIsoString,
) => {
  const claimNextFreeBlock = async (input: {
    readonly userId: string
    readonly runId: string
    readonly claimedBy: string
    readonly totalCombinations: bigint
    readonly blockSize?: bigint
  }): Promise<RecoveryBlockClaimResult> => {
    const blockSize = input.blockSize && input.blockSize > BigInt(0) ? input.blockSize : RECOVERY_BLOCK_SIZE
    if (input.totalCombinations <= BigInt(0)) return { block: null, exhausted: true }
    const totalBlocks = (input.totalCombinations + blockSize - BigInt(1)) / blockSize
    const maxRetries = 64

    for (let attempt = 0; attempt < maxRetries; attempt += 1) {
      const now = nowFn()
      const reused = await col.findOneAndUpdate(
        { userId: input.userId, runId: input.runId, status: 'free' },
        { $set: { status: 'claimed', claimedBy: input.claimedBy, claimedAt: now, updatedAt: now } },
        { sort: { blockIndex: 1 }, returnDocument: 'after', projection: { _id: 0 } },
      )
      if (reused) return { block: stripId(reused), exhausted: false }

      const latest = await col.findOne(
        { runId: input.runId },
        { sort: { blockIndex: -1 }, projection: { _id: 0, blockIndex: 1 } },
      )
      const nextIdx = BigInt(latest ? latest.blockIndex + 1 : 0)
      if (nextIdx >= totalBlocks) return { block: null, exhausted: true }

      const start = nextIdx * blockSize
      const rawEnd = start + blockSize
      const end = rawEnd < input.totalCombinations ? rawEnd : input.totalCombinations
      const doc: RecoveryBlockDocument = {
        runId: input.runId,
        userId: input.userId,
        blockIndex: Number(nextIdx),
        startIndex: start.toString(),
        endIndex: end.toString(),
        status: 'claimed',
        claimedBy: input.claimedBy,
        claimedAt: now,
        completedAt: null,
        updatedAt: now,
      }
      try {
        await col.insertOne(doc)
        return { block: doc, exhausted: false }
      } catch (err: unknown) {
        if (!isDuplicateKeyError(err)) throw err
      }
    }
    throw new Error('Exhausted retries claiming recovery block')
  }

  const markBlockDone = async (userId: string, runId: string, blockIndex: number, claimedBy?: string): Promise<boolean> => {
    const now = nowFn()
    const filter: Record<string, unknown> = { userId, runId, blockIndex, ...(claimedBy ? { claimedBy } : {}) }
    const res = await col.updateOne(filter, { $set: { status: 'done', completedAt: now, updatedAt: now } })
    return res.matchedCount > 0
  }

  const releaseBlock = async (userId: string, runId: string, blockIndex: number, claimedBy?: string): Promise<boolean> => {
    const now = nowFn()
    const filter: Record<string, unknown> = { userId, runId, blockIndex, status: 'claimed', ...(claimedBy ? { claimedBy } : {}) }
    const res = await col.updateOne(filter, { $set: { status: 'free', claimedBy: null, claimedAt: null, updatedAt: now } })
    return res.matchedCount > 0
  }

  const getBlockCounts = async (userId: string, runId: string): Promise<RecoveryBlockCounts> => {
    const [free, claimed, done] = await Promise.all([
      col.countDocuments({ userId, runId, status: 'free' }),
      col.countDocuments({ userId, runId, status: 'claimed' }),
      col.countDocuments({ userId, runId, status: 'done' }),
    ])
    return { free, claimed, done, totalAllocated: free + claimed + done }
  }

  return { claimNextFreeBlock, markBlockDone, releaseBlock, getBlockCounts }
}

const getSvc = async () => createRecoveryBlocksService(await getRecoveryBlocksCollection())

export const claimNextFreeBlock = async (input: {
  readonly userId: string
  readonly runId: string
  readonly claimedBy: string
  readonly totalCombinations: bigint
  readonly blockSize?: bigint
}): Promise<RecoveryBlockClaimResult> => (await getSvc()).claimNextFreeBlock(input)

export const markRecoveryBlockDone = async (userId: string, runId: string, blockIndex: number, claimedBy?: string): Promise<boolean> =>
  (await getSvc()).markBlockDone(userId, runId, blockIndex, claimedBy)

export const releaseRecoveryBlock = async (userId: string, runId: string, blockIndex: number, claimedBy?: string): Promise<boolean> =>
  (await getSvc()).releaseBlock(userId, runId, blockIndex, claimedBy)

export const getRecoveryBlockCounts = async (userId: string, runId: string): Promise<RecoveryBlockCounts> =>
  (await getSvc()).getBlockCounts(userId, runId)

export const deleteRecoveryBlocksByRunId = async (userId: string, runId: string): Promise<void> => {
  await (await getRecoveryBlocksCollection()).deleteMany({ userId, runId })
}

export const deleteRecoveryBlocksByUser = async (userId: string): Promise<void> => {
  await (await getRecoveryBlocksCollection()).deleteMany({ userId })
}
