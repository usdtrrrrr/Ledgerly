// lib/partial-key-recovery/history/history-session.ts — Stable non-secret per-browser device ID for same-session resume-lock detection
export const PKR_DEVICE_ID_KEY = 'ledgerly.pkr.device_id.v1'

const DEVICE_ID_RE = /^[a-zA-Z0-9._-]{4,80}$/
let fallbackDeviceId: string | null = null

const generateDeviceId = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `dev-${globalThis.crypto.randomUUID()}`
  }
  return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export const getOrCreatePkrDeviceId = (): string => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const existing = window.localStorage.getItem(PKR_DEVICE_ID_KEY)?.trim() ?? ''
      if (DEVICE_ID_RE.test(existing)) return existing
      const created = generateDeviceId()
      window.localStorage.setItem(PKR_DEVICE_ID_KEY, created)
      return created
    } catch {
      /* fall through to in-memory id */
    }
  }
  if (!fallbackDeviceId) fallbackDeviceId = generateDeviceId()
  return fallbackDeviceId
}

export const setPkrDeviceIdForTests = (id: string | null): void => {
  fallbackDeviceId = id
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (id === null) window.localStorage.removeItem(PKR_DEVICE_ID_KEY)
      else window.localStorage.setItem(PKR_DEVICE_ID_KEY, id)
    } catch {
      /* ignore */
    }
  }
}
