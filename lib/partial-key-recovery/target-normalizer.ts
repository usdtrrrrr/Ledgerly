// lib/partial-key-recovery/target-normalizer.ts — Shared normalizer and type detector for EVM target addresses, secp256k1 public keys, and TX hashes
export type DetectedTargetKind = 'empty' | 'address' | 'public-key' | 'tx-hash' | 'invalid'

export interface NormalizedTargetResult {
  readonly kind: DetectedTargetKind
  readonly normalized: string
  readonly bareHex: string
  readonly isValid: boolean
  readonly label: string
  readonly error: string | null
}

const stripPrefixAndWhitespace = (raw: string): string =>
  raw.trim().replace(/^0x/i, '').toLowerCase()

const HEX_ONLY_RE = /^[0-9a-f]+$/

export const normalizeTargetAddressInput = (raw: string): NormalizedTargetResult => {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { kind: 'empty', normalized: '', bareHex: '', isValid: true, label: '', error: null }
  }
  const bare = stripPrefixAndWhitespace(trimmed)
  if (!HEX_ONLY_RE.test(bare)) {
    return {
      kind: 'invalid',
      normalized: '',
      bareHex: '',
      isValid: false,
      label: 'Invalid',
      error: 'Target address must contain only hex characters (0-9, a-f)',
    }
  }
  if (bare.length !== 40) {
    return {
      kind: 'invalid',
      normalized: '',
      bareHex: '',
      isValid: false,
      label: 'Invalid',
      error: `Target address must be 40 hex characters (got ${bare.length})`,
    }
  }
  return {
    kind: 'address',
    normalized: `0x${bare}`,
    bareHex: bare,
    isValid: true,
    label: 'EVM Address',
    error: null,
  }
}

export const normalizePublicKeyInput = (raw: string): NormalizedTargetResult => {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { kind: 'empty', normalized: '', bareHex: '', isValid: true, label: '', error: null }
  }
  const bare = stripPrefixAndWhitespace(trimmed)
  if (!HEX_ONLY_RE.test(bare)) {
    return {
      kind: 'invalid',
      normalized: '',
      bareHex: '',
      isValid: false,
      label: 'Invalid',
      error: 'Public key must contain only hex characters (0-9, a-f)',
    }
  }
  if (/^(02|03)[0-9a-f]{64}$/.test(bare)) {
    return {
      kind: 'public-key',
      normalized: `0x${bare}`,
      bareHex: bare,
      isValid: true,
      label: 'Public Key (compressed)',
      error: null,
    }
  }
  if (/^04[0-9a-f]{128}$/.test(bare)) {
    return {
      kind: 'public-key',
      normalized: `0x${bare}`,
      bareHex: bare,
      isValid: true,
      label: 'Public Key (uncompressed)',
      error: null,
    }
  }
  return {
    kind: 'invalid',
    normalized: '',
    bareHex: '',
    isValid: false,
    label: 'Invalid',
    error: 'Public key must be 02/03 + 64 hex (compressed) or 04 + 128 hex (uncompressed)',
  }
}

export const normalizeTxHashInput = (raw: string): NormalizedTargetResult => {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { kind: 'empty', normalized: '', bareHex: '', isValid: true, label: '', error: null }
  }
  const bare = stripPrefixAndWhitespace(trimmed)
  if (!HEX_ONLY_RE.test(bare)) {
    return {
      kind: 'invalid',
      normalized: '',
      bareHex: '',
      isValid: false,
      label: 'Invalid',
      error: 'TX hash must contain only hex characters (0-9, a-f)',
    }
  }
  if (bare.length !== 64) {
    return {
      kind: 'invalid',
      normalized: '',
      bareHex: '',
      isValid: false,
      label: 'Invalid',
      error: `TX hash must be 64 hex characters (got ${bare.length})`,
    }
  }
  return {
    kind: 'tx-hash',
    normalized: `0x${bare}`,
    bareHex: bare,
    isValid: true,
    label: 'TX Hash',
    error: null,
  }
}

export const detectAndNormalizePubKeyOrTx = (raw: string): NormalizedTargetResult => {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { kind: 'empty', normalized: '', bareHex: '', isValid: true, label: '', error: null }
  }
  const bare = stripPrefixAndWhitespace(trimmed)
  if (!HEX_ONLY_RE.test(bare)) {
    return {
      kind: 'invalid',
      normalized: '',
      bareHex: '',
      isValid: false,
      label: 'Invalid',
      error: 'Enter a valid public key (02/03 + 64 hex, 04 + 128 hex) or TX hash (64 hex)',
    }
  }
  if (bare.length === 66 && (bare.startsWith('02') || bare.startsWith('03'))) {
    return normalizePublicKeyInput(trimmed)
  }
  if (bare.length === 130 && bare.startsWith('04')) {
    return normalizePublicKeyInput(trimmed)
  }
  if (bare.length === 64) {
    return normalizeTxHashInput(trimmed)
  }
  return {
    kind: 'invalid',
    normalized: '',
    bareHex: '',
    isValid: false,
    label: 'Invalid',
    error: `Expected 64 hex (TX hash), 66 hex starting with 02/03 (compressed pubkey), or 130 hex starting with 04 (uncompressed pubkey); got ${bare.length}`,
  }
}

export const canonicalTargetKey = (raw: string | undefined): string => {
  if (!raw) return ''
  const bare = stripPrefixAndWhitespace(raw)
  return HEX_ONLY_RE.test(bare) && bare.length > 0 ? `0x${bare}` : ''
}

export const validateRecoveryTargetFields = (fields: {
  readonly targetAddress?: unknown
  readonly targetPublicKey?: unknown
  readonly targetTxHash?: unknown
}): { readonly ok: true } | { readonly ok: false; readonly error: string } => {
  if (typeof fields.targetAddress === 'string' && fields.targetAddress.trim()) {
    const res = normalizeTargetAddressInput(fields.targetAddress)
    if (!res.isValid) return { ok: false, error: res.error ?? 'Invalid target address' }
  }
  if (typeof fields.targetPublicKey === 'string' && fields.targetPublicKey.trim()) {
    const res = normalizePublicKeyInput(fields.targetPublicKey)
    if (!res.isValid) return { ok: false, error: res.error ?? 'Invalid target public key' }
  }
  if (typeof fields.targetTxHash === 'string' && fields.targetTxHash.trim()) {
    const res = normalizeTxHashInput(fields.targetTxHash)
    if (!res.isValid) return { ok: false, error: res.error ?? 'Invalid target TX hash' }
  }
  return { ok: true }
}
