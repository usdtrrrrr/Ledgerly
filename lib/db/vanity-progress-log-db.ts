// lib/db/vanity-progress-log-db.ts — Lightweight MongoDB vanity_progress_log recording cumulative keys per run/session (no claim/lock/lookup logic)
import type { Collection, Db } from 'mongodb'
import { getMongoDb } from './mongo'
import { nowVietnamIsoString } from '../time-vn'

export type VanityProgressMode = 'raw-key' | 'seed-12' | 'base58'

export interface VanityProgressLogDocument {
  readonly userId: string
  readonly runId: string
  readonly sessionId: string
  readonly keysGenerated: number
  readonly mode?: VanityProgressMode
  readonly createdAt: string
  readonly updatedAt: string
}

export interface VanityProgressSummary {
  readonly sessionKeys: number
  readonly allTimeKeys: number
  readonly runKeys: number
  readonly runCount: number
}

export interface VanityProgressLogCollectionLike {
  createIndex: (spec: Record<string, 1 | -1>, opts?: Record<string, unknown>) => Promise<unknown>
  updateOne: (
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    opts?: Record<string, unknown>,
  ) => Promise<{ matchedCount: number; modifiedCount: number }>
  findDocs: (filter: Record<string, unknown>) => Promise<readonly VanityProgressLogDocument[]>
}

interface VanityProgressIndexCache {
  ensured: boolean
}

declare global {
  var __ledgerlyVanityProgressIdx: VanityProgressIndexCache | undefined
}

const idxCache: VanityProgressIndexCache = globalThis.__ledgerlyVanityProgressIdx ?? { ensured: false }
globalThis.__ledgerlyVanityProgressIdx = idxCache

const toSafeCount = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return 0
  return Math.floor(v)
}

export const getVanityProgressLogCollection = async (): Promise<Collection<VanityProgressLogDocument>> => {
  const db: Db = await getMongoDb()
  const col = db.collection<VanityProgressLogDocument>('vanity_progress_log')
  if (!idxCache.ensured) {
    try {
      await Promise.all([
        col.createIndex({ userId: 1, runId: 1 }, { unique: true, name: 'idx_vanity_progress_user_run_unique' }),
        col.createIndex({ userId: 1, sessionId: 1 }, { name: 'idx_vanity_progress_user_session' }),
      ])
      idxCache.ensured = true
    } catch {}
  }
  return col
}

const wrapMongoCollection = (col: Collection<VanityProgressLogDocument>): VanityProgressLogCollectionLike => ({
  createIndex: (spec, opts) => col.createIndex(spec, opts),
  updateOne: async (filter, update, opts) => {
    const res = await col.updateOne(filter, update, opts)
    return { matchedCount: res.matchedCount, modifiedCount: res.modifiedCount }
  },
  findDocs: (filter) =>
    col.find(filter, { projection: { _id: 0, userId: 1, runId: 1, sessionId: 1, keysGenerated: 1, mode: 1, createdAt: 1, updatedAt: 1 } }).toArray(),
})

export const createVanityProgressLogService = (
  col: VanityProgressLogCollectionLike,
  nowFn: () => string = nowVietnamIsoString,
) => {
  const recordProgressDelta = async (input: {
    readonly userId: string
    readonly runId: string
    readonly sessionId: string
    readonly deltaKeys: number
    readonly mode?: VanityProgressMode
  }): Promise<void> => {
    const delta = toSafeCount(input.deltaKeys)
    if (delta <= 0) return
    const now = nowFn()
    await col.updateOne(
      { userId: input.userId, runId: input.runId },
      {
        $inc: { keysGenerated: delta },
        $set: {
          sessionId: input.sessionId,
          updatedAt: now,
          ...(input.mode ? { mode: input.mode } : {}),
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    )
  }

  const getProgressSummary = async (input: {
    readonly readUserIds: readonly string[]
    readonly sessionId?: string
    readonly runId?: string
  }): Promise<VanityProgressSummary> => {
    const userIds = input.readUserIds.length > 0 ? [...input.readUserIds] : []
    if (userIds.length === 0) return { sessionKeys: 0, allTimeKeys: 0, runKeys: 0, runCount: 0 }
    const filter = userIds.length === 1 ? { userId: userIds[0] } : { userId: { $in: userIds } }
    const docs = await col.findDocs(filter)
    let allTimeKeys = 0
    let sessionKeys = 0
    let runKeys = 0
    for (const doc of docs) {
      const k = toSafeCount(doc.keysGenerated)
      allTimeKeys += k
      if (input.sessionId && doc.sessionId === input.sessionId) sessionKeys += k
      if (input.runId && doc.runId === input.runId) runKeys += k
    }
    return { sessionKeys, allTimeKeys, runKeys, runCount: docs.length }
  }

  return { recordProgressDelta, getProgressSummary }
}

const getSvc = async () => createVanityProgressLogService(wrapMongoCollection(await getVanityProgressLogCollection()))

export const recordVanityProgressDelta = async (input: {
  readonly userId: string
  readonly runId: string
  readonly sessionId: string
  readonly deltaKeys: number
  readonly mode?: VanityProgressMode
}): Promise<void> => (await getSvc()).recordProgressDelta(input)

export const getVanityProgressSummary = async (input: {
  readonly readUserIds: readonly string[]
  readonly sessionId?: string
  readonly runId?: string
}): Promise<VanityProgressSummary> => (await getSvc()).getProgressSummary(input)
