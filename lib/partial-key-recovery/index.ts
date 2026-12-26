// lib/partial-key-recovery/index.ts — Public API for Partial Key Recovery combinadics, sharding, and resumption
export type {
  BlankSlot,
  ContiguousBlankRange,
  KeyGranularity,
  KeyRecoveryCursor,
  KeyRecoveryShard,
  KeyRecoverySpeedEstimate,
  ParsedKeyTemplate,
} from './recovery-types'

export {
  computeOptimalDpMaskBits,
  createKangarooJumpTable,
  findContiguousBlankRange,
  solveKangarooCollision,
  type KangarooJumpTable,
} from './engines/kangaroo/kangaroo-math'

export {
  parseSecp256k1PublicKey,
  recoverPublicKeyFromRpcTx,
  resolvePublicKeyFromTxHash,
  type ParsedPublicKeyInfo,
} from './public-key-resolver'

export type {
  PartialKeyRecoveryWorkerStartPayload,
  PartialKeyRecoveryLogSample,
  PartialKeyRecoveryProgressEvent,
  PartialKeyRecoveryMatchEvent,
  PartialKeyRecoveryFinishedEvent,
  PartialKeyRecoveryErrorEvent,
  PartialKeyRecoveryWorkerMessage,
} from './worker-types'

export {
  normalizePastedKeyTemplate,
  parseKeyTemplate,
  sanitizeKeyTemplateInput,
} from './key-template'

export {
  fillInToIndex,
  indexToFillIn,
  indexToPrivateKey,
  materializePrivateKey,
  privateKeyToIndex,
} from './enumerator'

export {
  computePercentFromStartOffset,
  computeStartOffsetFromPercent,
  createRecoveryShards,
  findShardForIndex,
  mapLogicalSliceToPhysical,
  mapLogicalToPhysicalIndex,
  normalizeStartOffset,
  type PhysicalIndexSlice,
} from './sharding'

export {
  advanceRecoveryCursor,
  createRecoveryCursor,
  getNextKeyIndex,
  getNextPhysicalKeyIndex,
} from './cursor'

export {
  doesBlankFillExceedMaxRepeat,
  indexExceedsMaxRepeat,
  normalizePkrMaxRepeat,
  PKR_MAX_REPEAT_VALUES,
  type PkrMaxRepeat,
} from './repeat-filter'

export {
  computeSpeedEstimate,
  formatCombinationCount,
  formatRecoveryDuration,
} from './estimates'

export {
  runPartialKeyRecoverySearch,
} from './engines/linear/worker-runner'

export {
  startPartialKeyRecoveryPool,
  type PartialKeyRecoveryPoolOptions,
  type PartialKeyRecoveryPoolHandle,
} from './pool'

export {
  clearSavedRecoveryProgress,
  computeBigIntPercent,
  computeTemplateSignature,
  loadSavedRecoveryProgress,
  saveRecoveryProgress,
  type PersistedRecoveryProgress,
} from './storage'

export {
  buildRecoveryLogSnapshot,
  clearRecoveryWorkerLog,
  createRecoveryLogState,
  flushRecoveryLogIfDue,
  forceRecoveryLogSnapshot,
  PKR_LOG_INTERVAL_MS,
  PKR_LOG_RING_CAPACITY,
  pushRecoveryKangarooProgress,
  pushRecoveryShardProgress,
  recordRecoveryLogMatch,
  resetRecoveryLogForRun,
  setRecoveryLogRunStatus,
  syncIdleRecoveryShards,
  type RecoveryEngineMode,
  type RecoveryLogEvent,
  type RecoveryMatchSaveState,
  type RecoveryRecentMatchSnapshot,
  type RecoveryShardCardSnapshot,
  type RecoveryWorkerCardStatus,
  type RecoveryWorkerLogSnapshot,
  type RecoveryWorkerLogState,
} from './worker-log'

export type {
  LocalTemplateEntry,
  RecoveryHistoryFilter,
  RecoveryHistoryRecord,
  RecoveryHistorySource,
  RecoveryHistoryStatus,
  RecoveryHistorySyncState,
  RecoveryKangarooMeta,
  ShardRangeCheckpoint,
} from './history/history-types'

export {
  computeSummaryFromShards,
  sanitizeRecoveryHistoryRecord,
  stripForbiddenTemplateFields,
  toRemoteSyncPayload,
} from './history/history-sanitize'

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
} from './history/history-storage'

export {
  clearRemoteRecoveryHistory,
  deleteRemoteRecoveryHistory,
  fetchRemoteRecoveryHistory,
  getRecordsNeedingRemoteSync,
  pushRemoteRecoveryHistory,
  pushRemoteRecoveryHistoryBatch,
  type FetchRemoteHistoryResult,
} from './history/history-sync'

export {
  buildRecoveryHistoryRecord,
  type BuildHistoryRecordInput,
} from './history/history-builder'

export {
  bigIntCeilSqrt,
  BSGS_MAX_BABY_STEPS,
  BSGS_MAX_BITS,
  BSGS_MAX_COMBINATIONS,
  computeRangeBits,
  estimateBsgsParams,
  selectRecoveryEngine,
  type EngineSelectionResult,
} from './engine-selector'

export {
  batchProjectiveToAffineX,
  isPointInfinity,
  pointToEvmAddress,
  prepareBsgsTarget,
  verifyBsgsCandidate,
  type BsgsSolution,
} from './engines/bsgs/bsgs-math'

export {
  startBsgsSearch,
  type BsgsProgressUpdate,
  type BsgsRunnerHandle,
  type BsgsRunnerInput,
} from './engines/bsgs/bsgs-runner'

export { pushRecoveryBsgsProgress } from './worker-log'
export type { RecoveryBsgsMeta } from './history/history-types'

export {
  diffAddressWithTarget,
  diffFillInChars,
  formatBlankPositionsHeader,
  formatElapsedLabel,
  formatSampleTimeText,
  RECOVERY_SAVE_STATE_LABEL,
  type AddressTargetDiff,
  type FillInCharDiff,
  type TargetCharHighlight,
} from './sample-format'

export {
  canonicalTargetKey,
  detectAndNormalizePubKeyOrTx,
  normalizePublicKeyInput,
  normalizeTargetAddressInput,
  normalizeTxHashInput,
  validateRecoveryTargetFields,
  type DetectedTargetKind,
  type NormalizedTargetResult,
} from './target-normalizer'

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
} from './history/history-grouping'

export {
  createMultiJobCoordinator,
  getDefaultWorkerBudget,
  type MultiJobCheckpoint,
  type MultiJobCoordinatorOptions,
  type MultiJobDefinition,
  type MultiJobMatch,
  type MultiJobStatus,
  type MultiJobState,
} from './multi-job/multi-job-coordinator'

export {
  fetchRemoteRecoveryTemplate,
  migrateLegacyLocalTemplates,
  saveRemoteRecoveryTemplate,
  type RemoteRecoveryTemplate,
} from './sync/template-sync'

export {
  createDynamicBlockTracker,
  createRecoveryBlockClient,
  RECOVERY_BLOCK_SIZE,
  type CreateRecoveryBlockClientOptions,
  type DynamicBlockTracker,
  type RecoveryBlockClaimOutcome,
  type RecoveryBlockClient,
  type RecoveryBlockRange,
} from './sync/block-sync'
