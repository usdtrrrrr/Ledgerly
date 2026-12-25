// lib/vanity-exclusion-digest.ts — Digest-level fast-path exclusion matcher and safe storage helpers reusing lib/vanity-exclusions.ts
import {
  compileVanityExclusions,
  validateVanityExclusions,
  type CompiledVanityExclusions,
  type VanityExclusionConfig,
  type VanityExclusionRule,
} from '@/lib/vanity-exclusions'
import { digestToAddressLowerBody } from '@/lib/vanity-byte-matcher'

export const VANITY_EXCLUSIONS_STORAGE_KEY = 'ledgerly.vanity.exclusions.v1'
export const VANITY_EXCLUSIONS_EVENT = 'ledgerly-vanity-exclusions-change'

const EVM_DIGEST_OFFSET = 12
const EVM_DIGEST_LENGTH = 20

const hasDigestExcessiveRepeat = (digest: Uint8Array, maxRepeat: number): boolean => {
  if (maxRepeat >= 40) return false
  let prev = -1
  let runLen = 0
  for (let i = EVM_DIGEST_OFFSET; i < EVM_DIGEST_OFFSET + EVM_DIGEST_LENGTH; i += 1) {
    const byte = digest[i]
    const hi = (byte >> 4) & 0x0f
    const lo = byte & 0x0f
    if (hi === prev) {
      runLen += 1
      if (runLen > maxRepeat) return true
    } else {
      prev = hi
      runLen = 1
    }
    if (lo === prev) {
      runLen += 1
      if (runLen > maxRepeat) return true
    } else {
      prev = lo
      runLen = 1
    }
  }
  return false
}

const digestNibbleAt = (digest: Uint8Array, nibbleIdx: number): number => {
  const byte = digest[EVM_DIGEST_OFFSET + (nibbleIdx >> 1)]
  return (nibbleIdx & 1) === 0 ? (byte >> 4) & 0x0f : byte & 0x0f
}

const hexCharToNibble = (ch: string): number => {
  const code = ch.charCodeAt(0)
  if (code >= 48 && code <= 57) return code - 48
  return code - 87
}

const digestMatchesPrefix = (digest: Uint8Array, prefix: string): boolean => {
  for (let i = 0; i < prefix.length; i += 1) {
    if (digestNibbleAt(digest, i) !== hexCharToNibble(prefix[i])) return false
  }
  return true
}

const digestMatchesSuffix = (digest: Uint8Array, suffix: string): boolean => {
  const start = 40 - suffix.length
  for (let i = 0; i < suffix.length; i += 1) {
    if (digestNibbleAt(digest, start + i) !== hexCharToNibble(suffix[i])) return false
  }
  return true
}

export const isDigestExcluded = (digest: Uint8Array, compiled: CompiledVanityExclusions): boolean => {
  if (!compiled.active) return false
  if (compiled.maxRepeat !== null && hasDigestExcessiveRepeat(digest, compiled.maxRepeat)) return true
  for (let i = 0; i < compiled.prefixes.length; i += 1) {
    if (digestMatchesPrefix(digest, compiled.prefixes[i])) return true
  }
  for (let i = 0; i < compiled.suffixes.length; i += 1) {
    if (digestMatchesSuffix(digest, compiled.suffixes[i])) return true
  }
  if (compiled.contains.length > 0) {
    const body = digestToAddressLowerBody(digest)
    for (let i = 0; i < compiled.contains.length; i += 1) {
      if (body.includes(compiled.contains[i])) return true
    }
  }
  return false
}

const parseRuleArray = (raw: unknown): VanityExclusionRule[] => {
  if (!Array.isArray(raw)) return []
  const out: VanityExclusionRule[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const rec = item
    const kind = Reflect.get(rec, 'kind')
    const value = Reflect.get(rec, 'value')
    const id = Reflect.get(rec, 'id')
    const disabled = Reflect.get(rec, 'disabled')
    if ((kind === 'prefix' || kind === 'suffix' || kind === 'contains') && typeof value === 'string') {
      out.push({
        ...(typeof id === 'string' ? { id } : {}),
        kind,
        value,
        ...(typeof disabled === 'boolean' ? { disabled } : {}),
      })
    }
  }
  return out
}

export const loadStoredVanityExclusions = (): VanityExclusionConfig => {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return { rules: [], maxRepeat: null }
  try {
    const raw = window.localStorage.getItem(VANITY_EXCLUSIONS_STORAGE_KEY)
    if (!raw) return { rules: [], maxRepeat: null }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return { rules: [], maxRepeat: null }
    const rules = parseRuleArray(Reflect.get(parsed, 'rules'))
    const rawMax = Reflect.get(parsed, 'maxRepeat')
    const maxRepeat = typeof rawMax === 'number' && Number.isSafeInteger(rawMax) ? rawMax : null
    const check = validateVanityExclusions({ rules, maxRepeat })
    return check.valid ? { rules: check.rules.map((r) => ({ id: r.id, kind: r.kind, value: r.value })), maxRepeat: check.maxRepeat } : { rules: [], maxRepeat: null }
  } catch {
    return { rules: [], maxRepeat: null }
  }
}

export const saveStoredVanityExclusions = (config: VanityExclusionConfig): void => {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return
  try {
    window.localStorage.setItem(VANITY_EXCLUSIONS_STORAGE_KEY, JSON.stringify(config))
    window.dispatchEvent(new Event(VANITY_EXCLUSIONS_EVENT))
  } catch {
    // ignore storage quota errors
  }
}

export const safeCompileExclusions = (config?: VanityExclusionConfig | null): CompiledVanityExclusions => {
  try {
    return compileVanityExclusions(config)
  } catch {
    return compileVanityExclusions(null)
  }
}
