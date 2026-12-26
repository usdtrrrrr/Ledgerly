// lib/partial-key-recovery/sync/index.ts — Public barrel for recovery template and dynamic block synchronization
export {
  fetchRemoteRecoveryTemplate,
  migrateLegacyLocalTemplates,
  saveRemoteRecoveryTemplate,
  type RemoteRecoveryTemplate,
} from './template-sync'

export {
  createDynamicBlockTracker,
  createRecoveryBlockClient,
  RECOVERY_BLOCK_SIZE,
  type CreateRecoveryBlockClientOptions,
  type DynamicBlockTracker,
  type RecoveryBlockClaimOutcome,
  type RecoveryBlockClient,
  type RecoveryBlockRange,
} from './block-sync'
