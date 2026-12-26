// lib/partial-key-recovery/index.ts — Slim public barrel re-exporting domain barrels and root Partial Key Recovery modules
export * from './engines'
export * from './history'
export * from './multi-job'
export * from './sync'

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
  pushRecoveryBsgsProgress,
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
