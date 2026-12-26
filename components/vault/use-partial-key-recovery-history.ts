// components/vault/use-partial-key-recovery-history.ts — Hybrid localStorage + MongoDB history, server template sync, and one-time legacy template migration
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clearRemoteRecoveryHistory, deleteRemoteRecoveryHistory, fetchRemoteRecoveryHistory,
  fetchRemoteRecoveryTemplate, getRecordsNeedingRemoteSync, isRecordResumable,
  loadRecoveryHistory, MAX_RECOVERY_HISTORY, mergeRecoveryHistory, migrateLegacyLocalTemplates,
  PKR_HISTORY_KEY, pushRemoteRecoveryHistory, pushRemoteRecoveryHistoryBatch,
  saveRecoveryHistory, saveRemoteRecoveryTemplate,
  type RecoveryHistoryRecord, type RecoveryHistorySyncState, type RemoteRecoveryTemplate,
} from '@/lib/partial-key-recovery'

import { usePartialKeyCoordinatorStore } from '@/store/partial-key-coordinator'

const LOCAL_FLUSH_INTERVAL_MS = 2_000
const REMOTE_FLUSH_INTERVAL_MS = 15_000

const sortAndCap = (items: readonly RecoveryHistoryRecord[]): RecoveryHistoryRecord[] =>
  [...items].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)).slice(0, MAX_RECOVERY_HISTORY)

export const usePartialKeyRecoveryHistory = () => {
  const [history, setHistory] = useState<RecoveryHistoryRecord[]>([])
  const [syncState, setSyncState] = useState<RecoveryHistorySyncState>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [templateSyncFailed, setTemplateSyncFailed] = useState<boolean>(false)
  const [isLoadingRemote, setIsLoadingRemote] = useState<boolean>(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set())
  const [liveRunId, setLiveRunId] = useState<string | null>(null)

  const historyRef = useRef<RecoveryHistoryRecord[]>([])
  const lastLocalFlushRef = useRef<number>(0)
  const lastRemoteFlushRef = useRef<number>(0)
  const activeRunIdRef = useRef<string | null>(null)
  const savedTemplateRunIdsRef = useRef<Set<string>>(new Set())
  const migratedOnceRef = useRef<boolean>(false)

  const applyLocalHistory = useCallback((next: RecoveryHistoryRecord[]): void => {
    const sorted = sortAndCap(next)
    historyRef.current = sorted
    setHistory(sorted)
    saveRecoveryHistory(sorted)
  }, [])

  const showNotice = useCallback((msg: string): void => { setNotice(msg) }, [])

  const syncNow = useCallback(async (isInitial = false): Promise<void> => {
    if (isInitial) setIsLoadingRemote(true)
    setSyncState('syncing'); setSyncError(null)
    const res = await fetchRemoteRecoveryHistory('all')
    if (isInitial) setIsLoadingRemote(false)
    if (!res.ok) { setSyncState('offline'); setSyncError('Not synced · offline'); return }
    const pendingUpload = getRecordsNeedingRemoteSync(historyRef.current, res.runs, !isInitial)
    let merged = mergeRecoveryHistory(historyRef.current, res.runs)
    if (pendingUpload.length > 0) {
      const pendingIds = new Set(pendingUpload.map((r) => r.id))
      const uploaded = await pushRemoteRecoveryHistoryBatch(pendingUpload)
      merged = mergeRecoveryHistory(historyRef.current, res.runs)
      if (!uploaded) {
        applyLocalHistory(merged.map((r) => (pendingIds.has(r.id) ? { ...r, source: 'local' as const } : r)))
        setSyncState('offline'); setSyncError('Not synced · saved locally'); return
      }
      merged = merged.map((r) => (pendingIds.has(r.id) ? { ...r, source: 'synced' as const } : r))
      lastRemoteFlushRef.current = Date.now()
      if (!isInitial) showNotice(`Synced (${pendingUpload.length} uploaded)`)
    } else if (!isInitial) showNotice('Checkpoint synced')
    applyLocalHistory(merged)
    setSyncState('synced'); setSyncError(null)

    if (!migratedOnceRef.current) {
      migratedOnceRef.current = true
      const mig = await migrateLegacyLocalTemplates(merged)
      if (mig.uploaded > 0 && mig.cleared) {
        showNotice(`Migrated ${mig.uploaded} legacy template${mig.uploaded === 1 ? '' : 's'} to server & cleared local cache`)
      } else if (!mig.cleared && mig.uploaded > 0) {
        setTemplateSyncFailed(true); setSyncError('Not synced · legacy template migration incomplete')
      }
    }
  }, [applyLocalHistory, showNotice])

  useEffect(() => {
    const local = loadRecoveryHistory()
    historyRef.current = local
    setHistory(local)
    usePartialKeyCoordinatorStore.getState().registerHistoryListener((rec) => {
      const merged = mergeRecoveryHistory([rec], historyRef.current)
      historyRef.current = merged
      setHistory(merged)
    })
    void syncNow(true)
    return () => { usePartialKeyCoordinatorStore.getState().registerHistoryListener(null) }
  }, [syncNow])

  const pushRecordRemote = useCallback(async (record: RecoveryHistoryRecord, rawTemplate?: string): Promise<void> => {
    lastRemoteFlushRef.current = Date.now()
    setSyncState('syncing')
    let templateOk = true
    if (rawTemplate && !savedTemplateRunIdsRef.current.has(record.id)) {
      templateOk = await saveRemoteRecoveryTemplate({ runId: record.id, rawTemplate, granularity: record.granularity })
      if (templateOk) { savedTemplateRunIdsRef.current.add(record.id); setTemplateSyncFailed(false) }
      else setTemplateSyncFailed(true)
    }
    const historyOk = await pushRemoteRecoveryHistory(record)
    if (historyOk && templateOk) {
      applyLocalHistory(historyRef.current.map((r) => (r.id === record.id ? { ...r, source: 'synced' as const } : r)))
      setSyncState('synced'); setSyncError(null)
    } else {
      applyLocalHistory(historyRef.current.map((r) => (r.id === record.id ? { ...r, source: 'local' as const } : r)))
      setSyncState('offline')
      setSyncError(templateOk ? 'Not synced · saved locally' : 'Not synced · template upload failed')
    }
  }, [applyLocalHistory])

  const commitRecord = useCallback((
    record: RecoveryHistoryRecord,
    opts?: { readonly force?: boolean; readonly rawTemplate?: string },
  ): void => {
    const now = Date.now()
    const force = Boolean(opts?.force)
    if (!force && now - lastLocalFlushRef.current < LOCAL_FLUSH_INTERVAL_MS) return
    lastLocalFlushRef.current = now
    applyLocalHistory([record, ...historyRef.current.filter((r) => r.id !== record.id)])
    if (force || now - lastRemoteFlushRef.current >= REMOTE_FLUSH_INTERVAL_MS) {
      void pushRecordRemote(record, opts?.rawTemplate)
    }
  }, [applyLocalHistory, pushRecordRemote])

  const loadRemoteTemplate = useCallback((runId: string): Promise<RemoteRecoveryTemplate | null> =>
    fetchRemoteRecoveryTemplate(runId), [])

  const deleteRun = useCallback(async (id: string): Promise<void> => {
    savedTemplateRunIdsRef.current.delete(id)
    applyLocalHistory(historyRef.current.filter((r) => r.id !== id))
    if (!(await deleteRemoteRecoveryHistory(id))) { setSyncState('offline'); setSyncError('Not synced · deleted locally only') }
  }, [applyLocalHistory])

  const clearAllHistory = useCallback(async (): Promise<void> => {
    savedTemplateRunIdsRef.current.clear()
    historyRef.current = []; setHistory([])
    if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(PKR_HISTORY_KEY)
    if (!(await clearRemoteRecoveryHistory())) { setSyncState('offline'); setSyncError('Not synced · cleared locally only') }
  }, [])

  const clearCheckpointMarker = useCallback((id: string): void => { setDismissedIds((prev) => new Set(prev).add(id)) }, [])
  const unDismissCheckpoint = useCallback((id: string): void => {
    setDismissedIds((prev) => { if (!prev.has(id)) return prev; const n = new Set(prev); n.delete(id); return n })
  }, [])

  const findResumableForSignature = useCallback((signature: string): RecoveryHistoryRecord | null => {
    if (!signature) return null
    return history.find((r) => r.templateSignature === signature && isRecordResumable(r) && !dismissedIds.has(r.id)) ?? null
  }, [history, dismissedIds])

  return {
    history, syncState, syncError, templateSyncFailed, isLoadingRemote, notice, showNotice,
    activeRunIdRef, liveRunId, setLiveRunId, commitRecord, loadRemoteTemplate, deleteRun,
    clearAllHistory, syncNow, findResumableForSignature, clearCheckpointMarker, unDismissCheckpoint,
  }
}
