// lib/partial-key-recovery/sample-format.ts — Pure memory-only helpers for blank-position headers, fill-in char diffs, and log timestamps
import type { BlankSlot } from './recovery-types'

export interface FillInCharDiff {
  readonly char: string
  readonly changed: boolean
}

export const formatSampleTimeText = (ms: number): string => {
  const d = new Date(Number.isFinite(ms) && ms >= 0 ? ms : Date.now())
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  const milli = String(d.getMilliseconds()).padStart(3, '0')
  return `${hh}:${mm}:${ss}.${milli}`
}

export const formatBlankPositionsHeader = (slots: readonly BlankSlot[]): string => {
  if (slots.length === 0) return 'Blanks: none'
  const ranges: Array<{ start: number; end: number }> = []
  for (const slot of slots) {
    const start = slot.charOffset
    const end = slot.charOffset + slot.charLength - 1
    const last = ranges[ranges.length - 1]
    if (last && start === last.end + 1) {
      last.end = end
    } else {
      ranges.push({ start, end })
    }
  }
  const formatted = ranges.map((r) => (r.start === r.end ? `${r.start}` : `${r.start}–${r.end}`))
  return `Blanks: pos ${formatted.join(', ')}`
}

export const diffFillInChars = (
  current: string,
  previous?: string,
): FillInCharDiff[] => {
  const out: FillInCharDiff[] = []
  for (let i = 0; i < current.length; i += 1) {
    const ch = current[i] ?? ''
    const changed = typeof previous === 'string' && previous.length === current.length
      ? ch !== previous[i]
      : false
    out.push({ char: ch, changed })
  }
  return out
}

export const formatElapsedLabel = (elapsedMs: number): string => {
  const sec = Math.max(0, elapsedMs) / 1000
  if (sec >= 60) {
    const mins = Math.floor(sec / 60)
    const rem = (sec % 60).toFixed(0).padStart(2, '0')
    return `${mins}m ${rem}s`
  }
  return `${sec.toFixed(1)}s`
}

export const RECOVERY_SAVE_STATE_LABEL: Record<'not-saved' | 'saving' | 'saved' | 'not-synced', string> = {
  saved: 'Saved',
  saving: 'Saving',
  'not-saved': 'Not saved',
  'not-synced': 'Not synced',
}

export interface TargetCharHighlight {
  readonly char: string
  readonly matched: boolean
  readonly strongRun: boolean
}

export interface AddressTargetDiff {
  readonly prefix: string
  readonly chars: readonly TargetCharHighlight[]
  readonly matchCount: number
  readonly prefixRunLen: number
  readonly suffixRunLen: number
}

const strip0x = (raw: string): { prefix: string; body: string } => {
  const trimmed = raw.trim()
  if (trimmed.startsWith('0x') || trimmed.startsWith('0X')) {
    return { prefix: trimmed.slice(0, 2), body: trimmed.slice(2) }
  }
  return { prefix: '', body: trimmed }
}

export const diffAddressWithTarget = (address: string, targetAddress?: string): AddressTargetDiff | null => {
  if (!targetAddress || !targetAddress.trim()) return null
  const addrParts = strip0x(address)
  const targetParts = strip0x(targetAddress)
  if (targetParts.body.length !== 40 || addrParts.body.length !== 40) return null
  if (!/^[0-9a-fA-F]{40}$/.test(targetParts.body) || !/^[0-9a-fA-F]{40}$/.test(addrParts.body)) return null

  const addrLower = addrParts.body.toLowerCase()
  const targetLower = targetParts.body.toLowerCase()
  const matchedFlags: boolean[] = []
  let matchCount = 0
  for (let i = 0; i < 40; i += 1) {
    const ok = addrLower[i] === targetLower[i]
    matchedFlags.push(ok)
    if (ok) matchCount += 1
  }
  let prefixRunLen = 0
  while (prefixRunLen < 40 && matchedFlags[prefixRunLen]) prefixRunLen += 1
  let suffixRunLen = 0
  while (suffixRunLen < 40 && matchedFlags[39 - suffixRunLen]) suffixRunLen += 1

  const chars: TargetCharHighlight[] = []
  for (let i = 0; i < 40; i += 1) {
    const matched = matchedFlags[i]
    const inPrefix = prefixRunLen >= 3 && i < prefixRunLen
    const inSuffix = suffixRunLen >= 3 && i >= 40 - suffixRunLen
    chars.push({ char: addrParts.body[i] ?? '', matched, strongRun: matched && (inPrefix || inSuffix) })
  }
  return { prefix: addrParts.prefix, chars, matchCount, prefixRunLen, suffixRunLen }
}
