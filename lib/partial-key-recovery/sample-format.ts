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
