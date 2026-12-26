// lib/vanity-progress-client.ts — Zero-overhead throttled client reporter & compact formatter for vanity_progress_log
import type { VanityProgressMode } from '@/lib/db/vanity-progress-log-db'

const SESSION_ID_STORAGE_KEY = 'ledgerly.vanity.progress_session_id.v1'
const DEFAULT_FLUSH_INTERVAL_MS = 5000
const DEFAULT_NOTIFY_INTERVAL_MS = 250

export interface VanityProgressSnapshot {
  readonly sessionId: string
  readonly sessionKeys: number
  readonly allTimeKeys: number
  readonly synced: boolean
}

export interface CreateVanityProgressReporterOptions {
  readonly sessionId?: string
  readonly flushIntervalMs?: number
  readonly notifyIntervalMs?: number
  readonly endpoint?: string
  readonly fetchImpl?: typeof fetch
}

const COMPACT_UNITS: ReadonlyArray<{ readonly threshold: number; readonly suffix: string }> = [
  { threshold: 1e12, suffix: 'T' },
  { threshold: 1e9, suffix: 'B' },
  { threshold: 1e6, suffix: 'M' },
  { threshold: 1e3, suffix: 'K' },
]

export const formatCompactKeyCount = (rawCount: number): string => {
  const count = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0
  for (const unit of COMPACT_UNITS) {
    if (count >= unit.threshold) {
      const scaled = count / unit.threshold
      const formatted = scaled >= 100 ? Math.round(scaled).toString() : scaled.toFixed(1).replace(/\.0$/, '')
      return `${formatted}${unit.suffix}`
    }
  }
  return count.toLocaleString('en-US')
}

export const formatVanityCumulativeLabel = (sessionKeys: number, allTimeKeys: number): string =>
  `${formatCompactKeyCount(sessionKeys)} tried this session, ${formatCompactKeyCount(allTimeKeys)} all-time`

const resolveBrowserSessionId = (): string => {
  const fallback = `vsess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  if (typeof window === 'undefined') return fallback
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY)?.trim()
    if (existing && /^[a-zA-Z0-9._-]{1,80}$/.test(existing)) return existing
    window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, fallback)
  } catch {}
  return fallback
}

export const createVanityProgressReporter = (options: CreateVanityProgressReporterOptions = {}) => {
  const sessionId = options.sessionId?.trim() || resolveBrowserSessionId()
  const flushIntervalMs = Math.max(250, options.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS)
  const notifyIntervalMs = Math.max(50, options.notifyIntervalMs ?? DEFAULT_NOTIFY_INTERVAL_MS)
  const endpoint = options.endpoint ?? '/api/vanity/progress'
  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null)

  let baselineSessionKeys = 0
  let baselineAllTimeKeys = 0
  let synced = false
  let lastFlushMs = 0
  let lastNotifyMs = 0
  let activeFlushPromise: Promise<boolean> | null = null

  const latestByRun = new Map<string, { total: number; mode?: VanityProgressMode }>()
  const flushedByRun = new Map<string, number>()
  const listeners = new Set<() => void>()

  const getPendingTotal = (): number => {
    let pending = 0
    for (const [runId, entry] of latestByRun.entries()) {
      const acked = flushedByRun.get(runId) ?? 0
      if (entry.total > acked) pending += entry.total - acked
    }
    return pending
  }

  const getSnapshot = (): VanityProgressSnapshot => {
    const pending = getPendingTotal()
    const sessionKeys = baselineSessionKeys + pending
    const allTimeKeys = Math.max(sessionKeys, baselineAllTimeKeys + pending)
    return { sessionId, sessionKeys, allTimeKeys, synced }
  }

  const emit = (force = false): void => {
    const now = performance.now()
    if (!force && now - lastNotifyMs < notifyIntervalMs) return
    lastNotifyMs = now
    for (const fn of listeners) fn()
  }

  const sendDelta = (runId: string, deltaKeys: number, mode?: VanityProgressMode, keepalive = false): Promise<boolean> => {
    if (!fetchFn || deltaKeys <= 0 || activeFlushPromise) return Promise.resolve(false)
    const reqPromise: Promise<boolean> = fetchFn(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      keepalive,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, sessionId, deltaKeys, ...(mode ? { mode } : {}) }),
    })
      .then(async (res) => {
        if (!res.ok) return false
        flushedByRun.set(runId, (flushedByRun.get(runId) ?? 0) + deltaKeys)
        const data: unknown = await res.json().catch(() => null)
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const s = Reflect.get(data, 'sessionKeys')
          const a = Reflect.get(data, 'allTimeKeys')
          if (typeof s === 'number' && Number.isFinite(s)) baselineSessionKeys = Math.max(baselineSessionKeys, s)
          if (typeof a === 'number' && Number.isFinite(a)) baselineAllTimeKeys = Math.max(baselineAllTimeKeys, a)
        }
        synced = true
        emit(true)
        return true
      })
      .catch(() => false)
      .finally(() => {
        if (activeFlushPromise === reqPromise) activeFlushPromise = null
      })
    activeFlushPromise = reqPromise
    return reqPromise
  }

  const recordRunProgress = (runId: string, totalAttempts: number, mode?: VanityProgressMode): void => {
    const cleanRunId = runId.trim()
    const cleanTotal = Number.isFinite(totalAttempts) && totalAttempts > 0 ? Math.floor(totalAttempts) : 0
    if (!cleanRunId || cleanTotal <= 0) return
    const prev = latestByRun.get(cleanRunId)?.total ?? 0
    if (cleanTotal > prev) latestByRun.set(cleanRunId, { total: cleanTotal, mode })
    emit(false)

    const now = performance.now()
    if (now - lastFlushMs < flushIntervalMs) return
    const delta = cleanTotal - (flushedByRun.get(cleanRunId) ?? 0)
    if (delta <= 0) return
    lastFlushMs = now
    void sendDelta(cleanRunId, delta, mode, false)
  }

  const flushRunProgress = async (runId: string, finalAttempts: number, mode?: VanityProgressMode): Promise<boolean> => {
    const cleanRunId = runId.trim()
    const cleanTotal = Number.isFinite(finalAttempts) && finalAttempts > 0 ? Math.floor(finalAttempts) : 0
    if (!cleanRunId) return false
    const prev = latestByRun.get(cleanRunId)?.total ?? 0
    const nextTotal = Math.max(prev, cleanTotal)
    if (nextTotal > 0) latestByRun.set(cleanRunId, { total: nextTotal, mode })
    emit(true)
    if (activeFlushPromise) await activeFlushPromise
    const delta = nextTotal - (flushedByRun.get(cleanRunId) ?? 0)
    if (delta <= 0) return true
    lastFlushMs = performance.now()
    return sendDelta(cleanRunId, delta, mode, true)
  }

  const hydrate = async (): Promise<VanityProgressSnapshot> => {
    if (!fetchFn) return getSnapshot()
    try {
      const res = await fetchFn(`${endpoint}?sessionId=${encodeURIComponent(sessionId)}`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      })
      if (res.ok) {
        const data: unknown = await res.json().catch(() => null)
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const s = Reflect.get(data, 'sessionKeys')
          const a = Reflect.get(data, 'allTimeKeys')
          if (typeof s === 'number' && Number.isFinite(s)) baselineSessionKeys = Math.max(baselineSessionKeys, s)
          if (typeof a === 'number' && Number.isFinite(a)) baselineAllTimeKeys = Math.max(baselineAllTimeKeys, a)
          synced = true
          emit(true)
        }
      }
    } catch {}
    return getSnapshot()
  }

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  return { sessionId, recordRunProgress, flushRunProgress, hydrate, getSnapshot, subscribe }
}

let sharedReporter: ReturnType<typeof createVanityProgressReporter> | null = null

export const getSharedVanityProgressReporter = (): ReturnType<typeof createVanityProgressReporter> => {
  if (!sharedReporter) sharedReporter = createVanityProgressReporter()
  return sharedReporter
}
