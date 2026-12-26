// lib/partial-key-recovery/history/index.ts — Public barrel for recovery history types, sanitization, storage, sync, builder, and grouping
export type {
  LocalTemplateEntry,
  RecoveryBsgsMeta,
  RecoveryHistoryFilter,
  RecoveryHistoryRecord,
  RecoveryHistorySource,
  RecoveryHistoryStatus,
  RecoveryHistorySyncState,
  RecoveryKangarooMeta,
  ShardRangeCheckpoint,
} from './history-types'

export {
  computeSummaryFromShards,
  sanitizeRecoveryHistoryRecord,
  stripForbiddenTemplateFields,
  toRemoteSyncPayload,
} from './history-sanitize'

export {
  clearLegacyLocalTemplates,
  computeMaskedTemplatePreview,
  computeShardCheckpoints,
  filterRecoveryHistory,
  isRecordResumable,
  loadRecoveryHistory,
  MAX_RECOVERY_HISTORY,
  mergeRecoveryHistory,
  PKR_HISTORY_KEY,
  PKR_SAVE_TEMPLATES_KEY,
  PKR_TEMPLATES_KEY,
  readLegacyLocalTemplates,
  saveRecoveryHistory,
} from './history-storage'

export {
  clearRemoteRecoveryHistory,
  deleteRemoteRecoveryHistory,
  fetchRemoteRecoveryHistory,
  getRecordsNeedingRemoteSync,
  pushRemoteRecoveryHistory,
  pushRemoteRecoveryHistoryBatch,
  type FetchRemoteHistoryResult,
} from './history-sync'

export {
  buildRecoveryHistoryRecord,
  type BuildHistoryRecordInput,
} from './history-builder'

export {
  getOrCreatePkrDeviceId,
  PKR_DEVICE_ID_KEY,
  setPkrDeviceIdForTests,
} from './history-session'

export {
  computeRunPercentTested,
  formatBlanksAndOffset,
  formatElapsedCompact,
  formatHistoryTimestamp,
  formatShortTarget,
  groupRecoveryHistory,
  isRunActiveElsewhereRecently,
  resolveRecordTarget,
  resolveRunDisplayStatus,
  STALE_RUNNING_MS,
  type RecoveryDisplayStatus,
  type RecoveryHistoryGroup,
  type WalletLabelLookupItem,
} from './history-grouping'
