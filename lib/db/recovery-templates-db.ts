// lib/db/recovery-templates-db.ts — MongoDB recovery_templates collection scoped by userId (never returned in list responses)
import type { Collection, Db } from 'mongodb'
import { getMongoDb } from './mongo'
import { nowVietnamIsoString } from '../time-vn'

export interface RecoveryTemplateDocument {
  readonly runId: string
  readonly userId: string
  readonly templateSignature: string
  readonly rawTemplate: string
  readonly granularity: 'nibble' | 'byte'
  readonly createdAt: string
  readonly updatedAt: string
}

interface TemplateIndexCache {
  ensured: boolean
}

declare global {
  var __ledgerlyRecoveryTemplateIdx: TemplateIndexCache | undefined
}

const idxCache: TemplateIndexCache = globalThis.__ledgerlyRecoveryTemplateIdx ?? { ensured: false }
globalThis.__ledgerlyRecoveryTemplateIdx = idxCache

export const getRecoveryTemplatesCollection = async (): Promise<Collection<RecoveryTemplateDocument>> => {
  const db: Db = await getMongoDb()
  const col = db.collection<RecoveryTemplateDocument>('recovery_templates')
  if (!idxCache.ensured) {
    try {
      await col.createIndex(
        { userId: 1, runId: 1 },
        { unique: true, name: 'idx_recovery_templates_user_runId_unique' },
      )
      idxCache.ensured = true
    } catch {}
  }
  return col
}

export const upsertRecoveryTemplate = async (input: {
  readonly userId: string
  readonly runId: string
  readonly templateSignature: string
  readonly rawTemplate: string
  readonly granularity: 'nibble' | 'byte'
}): Promise<RecoveryTemplateDocument> => {
  const col = await getRecoveryTemplatesCollection()
  const nowIso = nowVietnamIsoString()
  await col.updateOne(
    { userId: input.userId, runId: input.runId },
    {
      $set: {
        templateSignature: input.templateSignature.toLowerCase(),
        rawTemplate: input.rawTemplate,
        granularity: input.granularity,
        updatedAt: nowIso,
      },
      $setOnInsert: {
        userId: input.userId,
        runId: input.runId,
        createdAt: nowIso,
      },
    },
    { upsert: true },
  )
  return {
    userId: input.userId,
    runId: input.runId,
    templateSignature: input.templateSignature.toLowerCase(),
    rawTemplate: input.rawTemplate,
    granularity: input.granularity,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
}

export const findRecoveryTemplateByRunId = async (
  userId: string,
  runId: string,
): Promise<RecoveryTemplateDocument | null> => {
  const col = await getRecoveryTemplatesCollection()
  return col.findOne({ userId, runId }, { projection: { _id: 0 } })
}

export const deleteRecoveryTemplateByRunId = async (userId: string, runId: string): Promise<void> => {
  const col = await getRecoveryTemplatesCollection()
  await col.deleteMany({ userId, runId })
}

export const deleteRecoveryTemplatesByUser = async (userId: string): Promise<void> => {
  const col = await getRecoveryTemplatesCollection()
  await col.deleteMany({ userId })
}
