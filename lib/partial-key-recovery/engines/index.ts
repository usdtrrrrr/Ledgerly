// lib/partial-key-recovery/engines/index.ts — Public barrel for Linear, BSGS, and Kangaroo recovery engines
export {
  computeOptimalDpMaskBits,
  createKangarooJumpTable,
  findContiguousBlankRange,
  solveKangarooCollision,
  type KangarooJumpTable,
} from './kangaroo/kangaroo-math'

export {
  runPartialKeyRecoverySearch,
} from './linear/worker-runner'

export {
  batchProjectiveToAffineX,
  isPointInfinity,
  pointToEvmAddress,
  prepareBsgsTarget,
  verifyBsgsCandidate,
  type BsgsSolution,
} from './bsgs/bsgs-math'

export {
  startBsgsSearch,
  type BsgsProgressUpdate,
  type BsgsRunnerHandle,
  type BsgsRunnerInput,
} from './bsgs/bsgs-runner'
