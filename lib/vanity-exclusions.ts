// lib/vanity-exclusions.ts — Pure vanity address exclusion rule validator and compiled fast-path matcher
import { validateStrictHexInput } from '@/lib/vanity-hex-words'
import { normalizeAddressBody } from '@/lib/vanity-positions'
import { MAX_VANITY_PATTERNS } from '@/lib/vanity-rules'

export const MAX_VANITY_EXCLUSION_RULES = MAX_VANITY_PATTERNS
export const MIN_EXCLUSION_MAX_REPEAT = 1
export const MAX_EXCLUSION_MAX_REPEAT = 40

export type VanityExclusionRuleKind = 'prefix' | 'suffix' | 'contains'

export interface VanityExclusionRule {
  readonly id?: string
  readonly kind: VanityExclusionRuleKind
  readonly value: string
  readonly disabled?: boolean
}

export interface VanityExclusionConfig {
  readonly rules?: readonly VanityExclusionRule[]
  readonly maxRepeat?: number | null
}

export interface NormalizedVanityExclusionRule {
  readonly id: string
  readonly kind: VanityExclusionRuleKind
  readonly value: string
}

export interface VanityExclusionValidationResult {
  readonly valid: boolean
  readonly rules: readonly NormalizedVanityExclusionRule[]
  readonly maxRepeat: number | null
  readonly errors: readonly string[]
}

export interface CompiledVanityExclusions {
  readonly active: boolean
  readonly prefixes: readonly string[]
  readonly suffixes: readonly string[]
  readonly contains: readonly string[]
  readonly maxRepeat: number | null
  readonly ruleCount: number
  readonly matches: (addressOrBody: string) => boolean
}

const isRuleKind = (value: unknown): value is VanityExclusionRuleKind =>
  value === 'prefix' || value === 'suffix' || value === 'contains'

const EMPTY_COMPILED_EXCLUSIONS: CompiledVanityExclusions = {
  active: false,
  prefixes: [],
  suffixes: [],
  contains: [],
  maxRepeat: null,
  ruleCount: 0,
  matches: (): boolean => false,
}

export const hasExcessiveHexRepeat = (body: string, maxRepeat: number): boolean => {
  if (body.length <= maxRepeat) return false
  let runLen = 1
  for (let i = 1; i < body.length; i += 1) {
    if (body.charCodeAt(i) === body.charCodeAt(i - 1)) {
      runLen += 1
      if (runLen > maxRepeat) return true
    } else {
      runLen = 1
    }
  }
  return false
}

const validateMaxRepeat = (raw: number | null | undefined): { value: number | null; error: string | null } => {
  if (raw === undefined || raw === null) return { value: null, error: null }
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < MIN_EXCLUSION_MAX_REPEAT || raw > MAX_EXCLUSION_MAX_REPEAT) {
    return {
      value: null,
      error: `maxRepeat must be an integer between ${MIN_EXCLUSION_MAX_REPEAT} and ${MAX_EXCLUSION_MAX_REPEAT}.`,
    }
  }
  return { value: raw, error: null }
}

const validateSingleRule = (
  rule: VanityExclusionRule,
  index: number,
): { rule: NormalizedVanityExclusionRule | null; error: string | null } => {
  if (!isRuleKind(rule.kind)) {
    return { rule: null, error: `Exclusion rule #${index + 1} has an invalid kind. Expected prefix, suffix, or contains.` }
  }
  if (typeof rule.value !== 'string') {
    return { rule: null, error: `Exclusion rule #${index + 1} (${rule.kind}) must be a hex string.` }
  }
  const stripped = normalizeAddressBody(rule.value)
  if (stripped.length === 0) {
    return { rule: null, error: `Exclusion rule #${index + 1} (${rule.kind}) must contain at least 1 hex character.` }
  }
  if (stripped.length > MAX_EXCLUSION_MAX_REPEAT) {
    return { rule: null, error: `Exclusion rule #${index + 1} (${rule.kind}) exceeds maximum of ${MAX_EXCLUSION_MAX_REPEAT} hex characters.` }
  }
  const hexCheck = validateStrictHexInput(stripped, {
    maxLength: MAX_EXCLUSION_MAX_REPEAT,
    fieldName: `Exclusion rule #${index + 1} (${rule.kind})`,
  })
  if (!hexCheck.valid) {
    return { rule: null, error: `Exclusion rule #${index + 1} (${rule.kind}) contains non-hex character(s). Only 0–9 and a–f are allowed.` }
  }
  const id = typeof rule.id === 'string' && rule.id.trim().length > 0 ? rule.id.trim() : `excl-${index + 1}`
  return { rule: { id, kind: rule.kind, value: hexCheck.cleanHex.toLowerCase() }, error: null }
}

export const validateVanityExclusions = (config?: VanityExclusionConfig | null): VanityExclusionValidationResult => {
  if (!config) return { valid: true, rules: [], maxRepeat: null, errors: [] }
  const errors: string[] = []
  const repeatCheck = validateMaxRepeat(config.maxRepeat)
  if (repeatCheck.error) errors.push(repeatCheck.error)
  const rawRules = config.rules ?? []
  if (!Array.isArray(rawRules)) {
    return { valid: false, rules: [], maxRepeat: repeatCheck.value, errors: [...errors, 'Exclusion rules must be an array.'] }
  }
  if (rawRules.length > MAX_VANITY_EXCLUSION_RULES) {
    return {
      valid: false,
      rules: [],
      maxRepeat: repeatCheck.value,
      errors: [...errors, `Maximum of ${MAX_VANITY_EXCLUSION_RULES} exclusion rules allowed.`],
    }
  }
  const seen = new Set<string>()
  const normalized: NormalizedVanityExclusionRule[] = []
  for (let i = 0; i < rawRules.length; i += 1) {
    const raw = rawRules[i]
    if (!raw || raw.disabled) continue
    const check = validateSingleRule(raw, i)
    if (check.error) {
      errors.push(check.error)
      continue
    }
    if (!check.rule) continue
    const dedupKey = `${check.rule.kind}:${check.rule.value}`
    if (seen.has(dedupKey)) continue
    seen.add(dedupKey)
    normalized.push(check.rule)
  }
  return { valid: errors.length === 0, rules: errors.length === 0 ? normalized : [], maxRepeat: repeatCheck.value, errors }
}

export const compileVanityExclusions = (config?: VanityExclusionConfig | null): CompiledVanityExclusions => {
  const validated = validateVanityExclusions(config)
  if (!validated.valid) throw new Error(validated.errors[0] ?? 'Invalid vanity exclusion configuration.')
  if (validated.rules.length === 0 && validated.maxRepeat === null) return EMPTY_COMPILED_EXCLUSIONS

  const prefixes: string[] = []
  const suffixes: string[] = []
  const contains: string[] = []
  for (const rule of validated.rules) {
    if (rule.kind === 'prefix') prefixes.push(rule.value)
    else if (rule.kind === 'suffix') suffixes.push(rule.value)
    else contains.push(rule.value)
  }
  const maxRepeat = validated.maxRepeat
  const matches = (addressOrBody: string): boolean => {
    const body = normalizeAddressBody(addressOrBody).toLowerCase()
    if (body.length === 0) return false
    if (maxRepeat !== null && hasExcessiveHexRepeat(body, maxRepeat)) return true
    for (let i = 0; i < prefixes.length; i += 1) if (body.startsWith(prefixes[i])) return true
    for (let i = 0; i < suffixes.length; i += 1) if (body.endsWith(suffixes[i])) return true
    for (let i = 0; i < contains.length; i += 1) if (body.includes(contains[i])) return true
    return false
  }
  return { active: true, prefixes, suffixes, contains, maxRepeat, ruleCount: validated.rules.length, matches }
}

export const isAddressExcluded = (addressOrBody: string, compiled: CompiledVanityExclusions): boolean => {
  if (!compiled.active) return false
  return compiled.matches(addressOrBody)
}
