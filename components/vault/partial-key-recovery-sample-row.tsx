// components/vault/partial-key-recovery-sample-row.tsx — Memory-only sample log row showing blank chars with diff highlight, address tap/copy, offset, and time
'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { diffFillInChars, type RecoveryLogEvent } from '@/lib/partial-key-recovery'

export interface PartialKeyRecoverySampleRowProps {
  readonly event: RecoveryLogEvent
  readonly previousFillIn?: string
}

const shortAddress = (address: string): string => {
  if (address.length <= 16) return address
  return `${address.slice(0, 10)}…${address.slice(-6)}`
}

export const PartialKeyRecoverySampleRow = ({
  event,
  previousFillIn,
}: PartialKeyRecoverySampleRowProps): React.ReactElement => {
  const [expandedAddr, setExpandedAddr] = useState<boolean>(false)
  const [copied, setCopied] = useState<boolean>(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const charDiffs = useMemo(
    () => (event.fillIn ? diffFillInChars(event.fillIn, previousFillIn) : []),
    [event.fillIn, previousFillIn],
  )

  const handleTapAddress = (): void => {
    setExpandedAddr((v) => !v)
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(event.address).then(
        () => {
          setCopied(true)
          if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
          copyTimerRef.current = setTimeout(() => {
            copyTimerRef.current = null
            setCopied(false)
          }, 1200)
        },
        () => {},
      )
    }
  }

  return (
    <div
      data-sample-id={event.id}
      className="py-1.5 space-y-1 text-[11px] font-mono tabular-nums"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          {event.fillIn ? (
            <span
              data-sample-fillin={event.fillIn}
              aria-label={`Blank characters ${event.fillIn}`}
              className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 tracking-wider shrink-0"
            >
              {charDiffs.map((d, idx) => (
                <span
                  key={idx}
                  data-changed={d.changed ? 'true' : 'false'}
                  className={d.changed ? 'text-amber-300 font-semibold' : 'text-slate-200'}
                >
                  {d.char}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-slate-500 shrink-0">—</span>
          )}
          <button
            type="button"
            onClick={handleTapAddress}
            aria-label={`Copy full address ${event.address}`}
            title={`Tap to reveal and copy ${event.address}`}
            className="inline-flex items-center gap-1 min-w-0 text-slate-200 hover:text-sky-300 cursor-pointer text-left"
          >
            <span className={expandedAddr ? 'break-all' : 'truncate'}>
              {expandedAddr ? event.address : shortAddress(event.address)}
            </span>
            {copied ? (
              <Check className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-3 h-3 text-slate-500 shrink-0" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[10px]">
          <span className="text-sky-300">#{event.offset}</span>
          <span className="text-slate-500">{event.timeText}</span>
        </div>
      </div>
    </div>
  )
}
